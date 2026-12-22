import { useState, useEffect, useCallback, useRef } from "react";
import { assistantAPI } from "../utils/api";
import {
  getAllMessages, addMessageRecord, putMessageRecords, clearMessages,
  getStoredDek, setStoredDek, getChatUser,
} from "../utils/chatDb";
import {
  generateDek, exportDek, importDek, encryptText, decryptText,
  deriveKek, wrapDek, unwrapDek, randomClientId,
} from "../utils/crypto";

// Per account, like the chat itself (chatDb.js).
const SYNC_FLAG = "expenseiq_assistant_sync_enabled";
const LAST_SYNCED = "expenseiq_assistant_last_synced_at";
const syncFlagKey = () => `${SYNC_FLAG}_${getChatUser()}`;
const lastSyncedKey = () => `${LAST_SYNCED}_${getChatUser()}`;

async function decryptRecord(dek, record) {
  try {
    const json = await decryptText(dek, record.iv, record.ciphertext);
    const parsed = JSON.parse(json);
    return { id: record.id, clientId: record.clientId, createdAt: record.createdAt, ...parsed };
  } catch (err) {
    console.error("Failed to decrypt a stored message:", err);
    return {
      id: record.id, clientId: record.clientId, createdAt: record.createdAt,
      role: "assistant", content: "Couldn't decrypt this message on this device.", isError: true,
    };
  }
}

// What a vacation plan card showed, in words, so the AI can keep working on the same
// trip in follow-ups (the card's figures aren't in the reply text).
// What really happened in an earlier reply (changes made, cards shown), so Aurora
// can follow the conversation instead of guessing what she did.
function doneNote(m) {
  if (m.role !== "assistant") return "";
  const done = (m.actions || []).map(a => a.message).filter(Boolean);
  const shown = (m.charts || []).map(c => {
    if (c.kind === "debt_plan_card" && c.plan) {
      const p = c.plan;
      return `debt plan card: ${p.first?.join(", ")} first from ${p.starts}, extra ${p.extra}/month, `
        + `${p.target?.name} paid off ${p.target?.paid_off_plan} (minimums only ${p.target?.paid_off_minimums_only})`;
    }
    return c.kind === "vacation" ? "" : `chart: ${c.title || c.kind}`;
  }).filter(Boolean);
  const parts = [done.length ? `changed: ${done.join("; ")}` : "", shown.length ? `shown: ${shown.join("; ")}` : ""].filter(Boolean);
  return parts.length ? `\n\n[In this reply, ${parts.join(". ")}]` : "";
}

function planNote(m) {
  const v = (m.charts || []).find(c => c.kind === "vacation" && c.plan);
  if (!v) return "";
  const p = v.plan, t = p.tickets, s = p.spending;
  const left = (p.home?.left_out_by_you || []).map(b => b.label);
  return `\n\n[Trip plan card shown: destination ${p.destination}, ${p.start} to ${p.end}, ${p.travellers} traveller(s), `
    + `ticket ${t.source === "yours" ? `${t.per_person} CAD per person (user's quote)` : "estimate"}, `
    + `daily ${s.daily} ${s.currency} (${s.source === "yours" ? "user's budget" : "estimate"})`
    + (left.length ? `, left out of the plan: ${[...new Set(left)].join(", ")}` : "")
    + ((p.home?.changed || []).length ? `, bills changed in the plan: ${p.home.changed.map(c => `${c.name} = ${c.to}`).join(", ")}` : "")
    + ((p.extra_costs || []).length ? `, costs added: ${p.extra_costs.map(c => `${c.label} ${c.amount}`).join(", ")}` : "")
    + (p.pay?.unpaid ? ", unpaid time off" : "")
    + ((p.home?.no_income || []).length ? `, income not counted while away: ${[...new Set(p.home.no_income.map(r => r.label))].join(", ")}` : "")
    + ". To change it, call plan_vacation again with these plus the change.]";
}

export function useAssistant() {
  const [messages, setMessages]       = useState([]);
  const [loaded,   setLoaded]         = useState(false);
  const [sending,  setSending]        = useState(false);
  const [error,    setError]          = useState(null);
  const [syncEnabled, setSyncEnabled] = useState(() => localStorage.getItem(syncFlagKey()) === "true");
  const [syncBusy,  setSyncBusy]      = useState(false);
  const [syncError, setSyncError]     = useState(null);

  const dekRef = useRef(null);
  const runningRef = useRef(null);          // the reply being worked out: { id, controller, stopped }
  const syncEnabledRef = useRef(syncEnabled);
  useEffect(() => { syncEnabledRef.current = syncEnabled; }, [syncEnabled]);

  const loadFromLocal = useCallback(async (dek) => {
    const records = await getAllMessages();
    const decrypted = await Promise.all(records.map(r => decryptRecord(dek, r)));
    setMessages(decrypted);
    return decrypted;
  }, []);

  // ── Init: load or generate this device's local DEK, then load history ──
  useEffect(() => {
    (async () => {
      let dekB64 = await getStoredDek();
      let dek;
      if (dekB64) {
        dek = await importDek(dekB64);
      } else {
        dek = await generateDek();
        dekB64 = await exportDek(dek);
        await setStoredDek(dekB64);
      }
      dekRef.current = dek;
      await loadFromLocal(dek);
      setLoaded(true);
    })();
  }, [loadFromLocal]);

  // ── If sync is already on, pull anything new since last time ──
  useEffect(() => {
    if (!loaded || !syncEnabled || !dekRef.current) return;
    (async () => {
      try {
        const since = localStorage.getItem(lastSyncedKey());
        const remote = await assistantAPI.pullMessages(since);
        if (remote && remote.length) {
          const records = remote.map(m => ({
            clientId: m.client_id, iv: m.iv, ciphertext: m.ciphertext,
            createdAt: new Date(m.created_at).getTime(),
          }));
          await putMessageRecords(records);
          localStorage.setItem(lastSyncedKey(), new Date().toISOString());
          await loadFromLocal(dekRef.current);
        }
      } catch (err) {
        console.error("Sync pull failed:", err);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, syncEnabled]);

  const pushToSync = useCallback(async (records) => {
    if (!syncEnabledRef.current || !records || records.length === 0) return;
    try {
      await assistantAPI.pushMessages(records.map(r => ({
        client_id: r.clientId, ciphertext: r.ciphertext, iv: r.iv,
      })));
      localStorage.setItem(lastSyncedKey(), new Date().toISOString());
    } catch (err) {
      console.error("Sync push failed:", err);
    }
  }, []);

  // payload: { role, content, actions?, isError? }
  const saveMessage = useCallback(async (payload) => {
    const dek = dekRef.current;
    const { iv, ciphertext } = await encryptText(dek, JSON.stringify(payload));
    const record = await addMessageRecord({
      clientId: randomClientId(), iv, ciphertext, createdAt: Date.now(),
    });
    setMessages(prev => [...prev, { ...payload, id: record.id, clientId: record.clientId, createdAt: record.createdAt }]);
    pushToSync([record]);
    return record;
  }, [pushToSync]);

  // `retry`: ask again after a failed reply, without adding the question twice.
  // `forceAi`: ask the AI properly when a quick answer missed the point.
  // `pro`: answer with Aurora Pro. `reask`: ask the last question again (Pro), without adding it twice.
  const sendMessage = useCallback(async (text, { retry = false, forceAi = false, pro = false, reask = false } = {}) => {
    const trimmed = (text || "").trim();
    if (!trimmed || sending || !dekRef.current) return null;

    setError(null);
    if (!retry && !forceAi && !reask) await saveMessage({ role: "user", content: trimmed, ...(pro ? { pro: true } : {}) });
    setSending(true);
    const run = { id: (window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).slice(0, 40),
                  controller: new AbortController(), stopped: false };
    runningRef.current = run;

    try {
      const historyRecords = await getAllMessages();
      const decrypted = await Promise.all(historyRecords.map(r => decryptRecord(dekRef.current, r)));
      // Error notes aren't part of the conversation, and the last 30
      // messages are plenty of context (and keep requests quick).
      // Asking properly: leave out quick answers, so the question is the last thing sent.
      const history = decrypted.filter(m => !m.isError && !((forceAi || reask) && m.quick))
        .map(m => ({ role: m.role, content: m.content + planNote(m) + doneNote(m) })).slice(-30);
      while (history.length && history[0].role !== "user") history.shift();
      while (history.length && history[history.length - 1].role !== "user") history.pop();
      const data = await assistantAPI.chat(history, { forceAi, pro, requestId: run.id, signal: run.controller.signal });
      if (run.stopped) throw new DOMException("Stopped", "AbortError");

      await saveMessage({ role: "assistant", content: data.reply || "Done.", actions: data.actions || [],
                          ...(data.charts?.length ? { charts: data.charts } : {}),
                          askedText: trimmed, ...(data.quick ? { quick: true } : {}), ...(data.pro ? { pro: true } : {}) });
      return data;
    } catch (err) {
      if (run.stopped || err?.name === "AbortError") {
        await saveMessage({ role: "assistant", content: "Stopped. Anything Aurora had already changed before you pressed Stop is kept.",
                            isError: true, stopped: true, retryText: trimmed });
        return null;
      }
      // Safari says "Load failed", Chrome "Failed to fetch": the connection
      // dropped or the server took too long / was restarting.
      const network = err instanceof TypeError || /load failed|failed to fetch|networkerror/i.test(err.message || "");
      const message = network
        ? "Couldn't reach Glacier — the connection dropped or the server took too long. Tap Retry to ask again."
        : err.message || "Something went wrong talking to the assistant.";
      setError(message);
      await saveMessage({ role: "assistant", content: message, isError: true, retryText: trimmed });
      return null;
    } finally {
      if (runningRef.current === run) runningRef.current = null;
      setSending(false);
    }
  }, [sending, saveMessage]);

  // Stop: drop the reply here and tell the server to stop at its next step.
  const stopReply = useCallback(() => {
    const run = runningRef.current;
    if (!run || run.stopped) return;
    run.stopped = true;
    assistantAPI.stopChat(run.id).catch(() => {});
    run.controller.abort();
  }, []);

  const resetConversation = useCallback(async () => {
    await clearMessages();
    setMessages([]);
    setError(null);
    if (syncEnabledRef.current) {
      try { await assistantAPI.clearSyncedMessages(); } catch (err) { console.error(err); }
      localStorage.removeItem(lastSyncedKey());
    }
  }, []);

  // Creates a new sync passphrase (first device) or joins an existing one
  // (any later device) — the server tells us which case we're in.
  const enableSync = useCallback(async (passphrase) => {
    setSyncBusy(true);
    setSyncError(null);
    try {
      const existing = await assistantAPI.getEncryptionKey();

      if (existing) {
        const { kek } = await deriveKek(passphrase, existing.salt);
        let unwrapped;
        try {
          unwrapped = await unwrapDek(existing.wrapped_dek, existing.wrap_iv, kek);
        } catch {
          throw new Error("That passphrase doesn't match your existing sync passphrase.");
        }

        // This device's own local-only history (if any) was encrypted
        // with a different key and can't be merged with the synced key —
        // clear it before switching, then pull the real synced history.
        await clearMessages();

        const dekB64 = await exportDek(unwrapped);
        await setStoredDek(dekB64);
        dekRef.current = unwrapped;

        const remote = await assistantAPI.pullMessages(null);
        const records = (remote || []).map(m => ({
          clientId: m.client_id, iv: m.iv, ciphertext: m.ciphertext,
          createdAt: new Date(m.created_at).getTime(),
        }));
        await putMessageRecords(records);
        localStorage.setItem(lastSyncedKey(), new Date().toISOString());
        await loadFromLocal(unwrapped);
      } else {
        const { kek, saltB64 } = await deriveKek(passphrase);
        const { wrappedDek, wrapIv } = await wrapDek(dekRef.current, kek);
        await assistantAPI.setEncryptionKey({
          wrapped_dek: wrappedDek, wrap_iv: wrapIv, salt: saltB64, kdf_iterations: 210000,
        });

        const localRecords = await getAllMessages();
        if (localRecords.length > 0) {
          await assistantAPI.pushMessages(localRecords.map(r => ({
            client_id: r.clientId, ciphertext: r.ciphertext, iv: r.iv,
          })));
        }
        localStorage.setItem(lastSyncedKey(), new Date().toISOString());
      }

      localStorage.setItem(syncFlagKey(), "true");
      setSyncEnabled(true);
    } catch (err) {
      setSyncError(err.message || "Couldn't enable sync.");
      throw err;
    } finally {
      setSyncBusy(false);
    }
  }, [loadFromLocal]);

  // Stops this device from syncing. Doesn't delete history already on the
  // server — use resetConversation (or another synced device) for that.
  const disableSync = useCallback(() => {
    localStorage.removeItem(syncFlagKey());
    localStorage.removeItem(lastSyncedKey());
    setSyncEnabled(false);
  }, []);

  return {
    messages, loaded, sending, error,
    sendMessage, stopReply, resetConversation,
    syncEnabled, syncBusy, syncError, enableSync, disableSync,
  };
}
