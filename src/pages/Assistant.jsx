import { useState, useRef, useEffect, useCallback } from "react";
import { useAssistant } from "../hooks/useAssistant";
import Icon, { stripEmoji } from "../components/Icon";
import { assistantAPI } from "../utils/api";
import AuroraChart from "../components/AuroraChart";
import VacationPlan from "../components/VacationPlan";
import DebtPlan from "../components/DebtPlan";
import AuroraLogo from "../components/AuroraLogo";

// Answered instantly from your own figures (no AI needed): see backend assistant/quick.py.
// The server sends the same list plus the user's own often-asked questions.
const SUGGESTIONS = [
  "When am I debt-free?",
  "What's due this week?",
  "How much did I spend last month?",
  "Which card should get the extra?",
  "How much did I spend on coffee?",
  "What's my credit utilization?",
  "How are my savings goals?",
  "How much interest am I paying?",
  "What are my planned recurring payments?",
];

// Quick questions: yours (learned from what you ask often) and the common ones.
// ⚡ = answered instantly from your data; the rest go to the AI.
function useQuickQuestions() {
  const [data, setData] = useState({ yours: [], common: SUGGESTIONS, proAllowed: false });
  const load = useCallback(() => {
    assistantAPI.quickQuestions().then(d => setData({ yours: d.yours || [], common: d.common || SUGGESTIONS,
                                                      proAllowed: !!d.pro_allowed })).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  const hide = async text => {
    setData(d => ({ ...d, yours: d.yours.filter(q => q.text !== text) }));
    try { await assistantAPI.hideQuickQuestion(text); } catch { load(); }
  };
  return { ...data, load, hide };
}

function QuickList({ yours, common, onAsk, onHide }) {
  const mine = new Set(yours.map(q => q.text.toLowerCase().replace(/[?!.]/g, "").trim()));
  const others = common.filter(c => !mine.has(c.toLowerCase().replace(/[?!.]/g, "").trim()));
  const chip = { display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left", fontSize: 14,
                 color: "var(--text)", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10,
                 padding: "11px 12px", cursor: "pointer", fontFamily: "inherit", minHeight: 44 };
  const head = { fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", margin: "4px 2px 6px" };
  return (
    <div>
      {yours.length > 0 && (
        <>
          <div style={head}>Yours</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 12 }}>
            {yours.map(q => (
              <div key={q.text} style={{ display: "flex", gap: 6 }}>
                <button style={chip} onClick={() => onAsk(q.text)}>
                  {q.instant ? <Icon name="zap" size={14} color="var(--accent-text)" /> : <Icon name="chat" size={14} color="var(--muted)" />}
                  <span style={{ flex: 1, minWidth: 0 }}>{q.text}</span>
                </button>
                <button onClick={() => onHide(q.text)} aria-label={`Remove "${q.text}" from quick questions`}
                  style={{ ...chip, width: 44, flexShrink: 0, justifyContent: "center", padding: 0, color: "var(--muted)" }}>
                  <Icon name="x" size={14} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <div style={head}>Common</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {others.map(s => (
          <button key={s} style={chip} onClick={() => onAsk(s)}>
            <Icon name="zap" size={14} color="var(--accent-text)" /><span style={{ flex: 1 }}>{s}</span>
          </button>
        ))}
      </div>
      <div style={{ fontSize: 11, color: "var(--faint2)", margin: "10px 2px 0", lineHeight: 1.5 }}>
        ⚡ Instant, from your own data. Questions you ask twice or more show up under "Yours".
      </div>
    </div>
  );
}

const ALERT_COLORS = { danger: "#e11d48", warning: "#d97706", info: "var(--accent)", good: "#059669" };

// Things Aurora would flag right now, and what she's noticed on her own (good
// news too), shown before the first message.
function Heads({ onAsk }) {
  const [data, setData] = useState({ alerts: [], noticed: [] });
  useEffect(() => {
    let alive = true;
    assistantAPI.alerts().then(d => alive && setData({ alerts: d.alerts || [], noticed: d.noticed || [] })).catch(() => {});
    return () => { alive = false; };
  }, []);
  const { alerts, noticed } = data;
  // Room for both: the most urgent alerts, then what she's noticed.
  const shownNoticed = noticed.slice(0, alerts.length ? 2 : 4);
  const shown = [...alerts.slice(0, 4 - shownNoticed.length), ...shownNoticed];
  const more = alerts.length + noticed.length - shown.length;
  if (!shown.length) return null;
  return (
    <div style={{ maxWidth: 420, margin: "0 auto 14px", border: "1px solid var(--border)", borderRadius: 10,
                  background: "var(--card)", overflow: "hidden" }}>
      <div style={{ padding: "8px 12px", fontSize: 12, fontWeight: 700, color: "var(--muted)", display: "flex",
                    alignItems: "center", gap: 6, borderBottom: "1px solid var(--subtle2)" }}>
        <Icon name="bell" size={13} /> Worth a look
      </div>
      {shown.map((a, i) => (
        <button key={i} onClick={() => onAsk(a.severity === "good" ? `Tell me more about this good news: ${a.title}`
                                                                   : `Tell me more about this: ${a.title}`)}
          style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 12px", background: "transparent",
                   border: "none", borderTop: i ? "1px solid var(--subtle2)" : "none", cursor: "pointer",
                   fontFamily: "inherit", color: "var(--text)" }}>
          <div style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
            {a.severity === "good"
              ? <Icon name="sparkles" size={12} color={ALERT_COLORS.good} style={{ flexShrink: 0 }} />
              : <span style={{ width: 7, height: 7, borderRadius: 4, background: ALERT_COLORS[a.severity] || "#64748b", flexShrink: 0 }} />}
            {a.title}
          </div>
          <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 2, marginLeft: 13, display: "-webkit-box",
                        WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{a.detail}</div>
        </button>
      ))}
      {more > 0 && (
        <button onClick={() => onAsk("What needs my attention, and what have you noticed?")}
          style={{ width: "100%", padding: "7px 12px", fontSize: 12, color: "var(--accent-text)", background: "transparent",
                   border: "none", borderTop: "1px solid var(--subtle2)", cursor: "pointer", fontFamily: "inherit" }}>
          {more} more — ask Aurora
        </button>
      )}
    </div>
  );
}

const KIND_ORDER = ["goal", "matters", "decision", "worry", "preference", "fact"];
const KIND_HEADS = { goal: "Goals", matters: "What matters to you", decision: "Decisions you've made",
                     worry: "Worries", preference: "How you like things", fact: "Facts" };

// "What Aurora knows": the notes she keeps about you, from your own words. Remove any.
function KnowsPanel({ onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [confirmAll, setConfirmAll] = useState(false);
  useEffect(() => {
    assistantAPI.memories().then(setData).catch(() => setError("Couldn't load your notes. Try again in a moment."));
  }, []);
  const run = async fn => {
    setError("");
    try { setData(await fn()); } catch { setError("That didn't work. Try again in a moment."); }
  };
  const notes = data?.notes || [];
  const groups = KIND_ORDER.map(k => [k, notes.filter(n => n.kind === k)]).filter(([, list]) => list.length);
  return (
    <div role="dialog" aria-label="What Aurora knows about you"
      style={{ position: "absolute", inset: 0, zIndex: 5, background: "var(--bg)", borderRadius: 12,
               border: "1px solid var(--border)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 14px",
                    borderBottom: "1px solid var(--border)", background: "var(--card)" }}>
        <Icon name="user" size={15} color="var(--accent-text)" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>What Aurora knows about you</div>
          <div style={{ fontSize: 11.5, color: "var(--muted)" }}>
            Saved only from what you've told her{data ? ` · ${notes.length} of ${data.max}` : ""}
          </div>
        </div>
        <button onClick={onClose} aria-label="Close" style={syncBtnStyle}><Icon name="x" size={14} /></button>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "10px 14px" }}>
        {error && <div style={{ color: "#e11d48", fontSize: 13, marginBottom: 8 }}>{error}</div>}
        {!data && !error && <div style={{ color: "var(--muted)", fontSize: 13, padding: 20, textAlign: "center" }}>Loading…</div>}
        {data && !notes.length && (
          <div style={{ color: "var(--muted)", fontSize: 13, padding: "20px 6px", lineHeight: 1.6, textAlign: "center" }}>
            Nothing yet. Tell Aurora about your goals, what matters to you or decisions you've made, and she'll keep them in mind.
          </div>
        )}
        {groups.map(([kind, list]) => (
          <div key={kind} style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase",
                          letterSpacing: "0.5px", margin: "4px 2px 6px" }}>{KIND_HEADS[kind]}</div>
            {list.map(n => (
              <div key={n.id} style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "8px 10px",
                                       background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8,
                                       marginBottom: 6 }}>
                <div style={{ flex: 1, minWidth: 0, fontSize: 13.5, color: "var(--text)", lineHeight: 1.45,
                              overflowWrap: "anywhere" }}>{n.text}</div>
                <button onClick={() => run(() => assistantAPI.forgetMemory(n.id))} aria-label={`Forget: ${n.text}`}
                  style={{ ...syncBtnStyle, padding: "4px 6px", flexShrink: 0 }}>
                  <Icon name="trash" size={13} />
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>
      {notes.length > 0 && (
        <div style={{ padding: "10px 14px", borderTop: "1px solid var(--border)", background: "var(--card)",
                      display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {confirmAll ? (
            <>
              <span style={{ fontSize: 12.5, color: "var(--text)", flex: 1, minWidth: 160 }}>Forget all {notes.length} notes? This can't be undone.</span>
              <button onClick={() => setConfirmAll(false)} style={syncBtnStyle}>Cancel</button>
              <button onClick={() => { setConfirmAll(false); run(assistantAPI.forgetAllMemories); }}
                style={{ ...syncBtnStyle, color: "#e11d48", borderColor: "#e11d48" }}>Forget all</button>
            </>
          ) : (
            <button onClick={() => setConfirmAll(true)} style={{ ...syncBtnStyle, color: "var(--muted)" }}>Forget everything</button>
          )}
        </div>
      )}
    </div>
  );
}

// Light formatting for Aurora's replies: **bold**, !!important!! (red, bold), "- " bullet lists and
// "| a | b |" tables. Built from React elements (text is never parsed as
// HTML), so anything in a reply is shown, not run.
// Markdown escapes ("upg\*paymentico") are shown without the backslash.
const unescape = s => s.replace(/\\([*_#|`[\]()>~-])/g, "$1");

// !!text!! marks what matters most (due today, over a limit, a warning): red and bold.
function Inline({ text }) {
  // **!!x!!** (bold around a red part) would leave stray stars: the red part is already bold.
  return String(text).replace(/\*\*(!!(?:[^!]|![^!])+!!)\*\*/g, "$1").split(/(!!(?:[^!]|![^!])+!!)/g).map((part, i) =>
    part.startsWith("!!") && part.endsWith("!!") && part.length > 4
      ? <strong key={i} className="aurora-important"><Bold text={part.slice(2, -2).replace(/\*\*/g, "")} /></strong>
      : <Bold key={i} text={part} />);
}

function Bold({ text }) {
  // Bold first (it may contain escaped stars), then everything else.
  return String(text).split(/(\*\*(?:\\.|[^*\\])+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4
      ? <strong key={i}>{unescape(part.slice(2, -2))}</strong>
      : <span key={i}>{unescape(part.replace(/(^|\s)\*([^*\s][^*]*)\*(?=\s|$)/g, "$1$2"))}</span>);
}

function RichText({ text }) {
  const lines = String(text || "").split("\n");
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().slice(1, -1).split("|").map(c => c.trim()));
        i++;
      }
      i--;
      blocks.push({ type: "table", rows });
    } else if (/^\s*([-•*]|\d+\.)\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*([-•*]|\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-•*]|\d+\.)\s+/, ""));
        i++;
      }
      i--;
      blocks.push({ type: "list", items });
    } else {
      blocks.push({ type: "text", text: line.replace(/^#{1,4}\s+/, "") , heading: /^#{1,4}\s+/.test(line) });
    }
  }
  return blocks.map((b, i) => {
    if (b.type === "table") {
      return (
        <div key={i} style={{ overflowX: "auto", margin: "6px 0" }}>
          <table className="aurora-table" style={{ borderCollapse: "collapse", fontSize: 13, width: "max-content", minWidth: "100%" }}>
            <tbody>
              {b.rows.map((r, ri) => (
                <tr key={ri} style={{ borderTop: ri ? "1px solid var(--subtle2)" : "none" }}>
                  {r.map((c, ci) => {
                    const Cell = ri === 0 ? "th" : "td";
                    return (
                      <Cell key={ci} style={{ padding: "4px 8px 4px 0", textAlign: ci && /^[-−]?[A-Z$€£₹]*\$?[\d,.]+/.test(c) ? "right" : "left",
                                             fontWeight: ri === 0 ? 700 : 400, whiteSpace: ci ? "nowrap" : "normal",
                                             // never squeeze a column to a letter a line: wrap at spaces, else scroll sideways
                                             wordBreak: "normal", overflowWrap: "normal", minWidth: ci ? undefined : "8em", maxWidth: ci ? undefined : "22em" }}>
                        <Inline text={c} />
                      </Cell>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    if (b.type === "list") {
      return (
        <ul key={i} style={{ margin: "4px 0", paddingLeft: 18 }}>
          {b.items.map((it, ii) => <li key={ii} style={{ margin: "2px 0" }}><Inline text={it} /></li>)}
        </ul>
      );
    }
    return b.text.trim() === ""
      ? <div key={i} style={{ height: 6 }} />
      : <div key={i} style={b.heading ? { fontWeight: 700, marginTop: 4 } : undefined}><Inline text={b.text} /></div>;
  });
}

function ActionChips({ actions }) {
  if (!actions || actions.length === 0) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
      {actions.map((a, i) => (
        <div
          key={i}
          style={{
            fontSize:     12,
            fontWeight:   600,
            color:        "#059669",
            background:   "rgba(5,150,105,0.1)",
            border:       "1px solid rgba(5,150,105,0.25)",
            borderRadius: 8,
            padding:      "6px 10px",
            display:      "flex",
            alignItems:   "center",
            gap:          6,
          }}
        >
          <Icon name="check-circle" size={13} /> {a.message}
        </div>
      ))}
    </div>
  );
}

const PRO = "#7c3aed";

// Questions that deserve Aurora Pro: plans, decisions, trade-offs. Logging and
// lookups ("coffee 4.50", "what's due this week") stay on the everyday model.
const BIG_QUESTION = /\b(plan|planning|strategy|roadmap|should i|shall i|can i afford|afford|pay(ing)? off|clear (my|the)|save (up )?for|saving for|invest|retire|what should i (cut|do)|cut back|help me (decide|figure|plan|choose|think)|decide|decision|which (is|would be) better|compare|pros and cons|worth it|optimi[sz]e|restructure|consolidat|refinanc)/i;
function needsPro(text, quickTexts = []) {
  const t = (text || "").trim();
  if (t.length < 20 || /^[^\d]*\d+(\.\d+)?\s*$/.test(t)) return false;            // "coffee 4.50"
  const norm = s => s.toLowerCase().replace(/[?!.]/g, "").trim();
  if (quickTexts.some(q => norm(q) === norm(t))) return false;                     // a free quick answer
  return BIG_QUESTION.test(t);
}

function ProBadge() {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10, fontWeight: 800, letterSpacing: 0.6,
                   textTransform: "uppercase", color: PRO, border: `1px solid color-mix(in srgb, ${PRO} 45%, transparent)`,
                   background: `color-mix(in srgb, ${PRO} 10%, transparent)`, borderRadius: 999, padding: "1px 7px" }}>
      <AuroraLogo size={14} pro title="Aurora Pro" /> Aurora Pro
    </span>
  );
}

function MessageBubble({ message, onRetry, canRetry, onAskAi, onAskPro }) {
  const isUser = message.role === "user";
  return (
    <div style={{
      display:        "flex",
      justifyContent: isUser ? "flex-end" : "flex-start",
      marginBottom:   14,
    }}>
      <div className={`aurora-bubble ${isUser ? "user" : "bot"}${message.charts?.length ? " has-chart" : ""}`} style={{
        padding:      "10px 14px",
        borderRadius: isUser ? "14px 14px 2px 14px" : "14px 14px 14px 2px",
        background:   isUser ? "var(--accent)" : "var(--card)",
        color:        isUser ? "var(--accent-ink)" : "var(--text)",
        border:       isUser ? "none" : "1px solid var(--border)",
        boxShadow:    `0 1px 2px var(--shadow)`,
        fontSize:     14,
        lineHeight:   1.5,
        whiteSpace:   isUser ? "pre-wrap" : "normal",
        wordBreak:    "break-word",
      }}>
        {message.pro && (
          <div style={{ marginBottom: 6 }}><ProBadge /></div>
        )}
        {message.isError && (
          <Icon name="warning" size={14} color="#d97706" style={{ marginRight: 6, verticalAlign: "-2px" }} />
        )}
        {message.isError ? stripEmoji(message.content) : isUser ? message.content : <RichText text={message.content} />}
        {!isUser && (message.charts || []).map((c, i) => (
          c.kind === "vacation" && c.plan ? <VacationPlan key={i} plan={c.plan} />
            : c.kind === "debt_plan_card" && c.plan ? <DebtPlan key={i} plan={c.plan} /> : <AuroraChart key={i} chart={c} />
        ))}
        {!isUser && <ActionChips actions={message.actions} />}
        {message.quick && message.askedText && onAskAi && (
          <button onClick={() => onAskAi(message.askedText)}
            style={{ display: "block", marginTop: 8, fontSize: 12, fontWeight: 600, color: "var(--accent-text)",
                     background: "none", border: "none", padding: "4px 0", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
            Not what you asked? Ask Aurora properly
          </button>
        )}
        {!isUser && !message.isError && !message.pro && message.askedText && onAskPro && needsPro(message.askedText) && (
          <button onClick={() => onAskPro(message.askedText)}
            style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 10, fontSize: 12, fontWeight: 700,
                     color: PRO, background: `color-mix(in srgb, ${PRO} 8%, transparent)`,
                     border: `1px solid color-mix(in srgb, ${PRO} 30%, transparent)`, borderRadius: 8, padding: "5px 10px",
                     cursor: "pointer", fontFamily: "inherit" }}>
            <Icon name="sparkles" size={12} /> Ask Aurora Pro for a deeper answer
          </button>
        )}
        {message.isError && message.retryText && canRetry && (
          <button onClick={() => onRetry(message.retryText)}
            style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 8, fontSize: 12, fontWeight: 700,
                     color: "var(--accent-text)", background: "color-mix(in srgb, var(--accent) 8%, transparent)", border: "1px solid color-mix(in srgb, var(--accent) 25%, transparent)",
                     borderRadius: 8, padding: "5px 10px", cursor: "pointer", fontFamily: "inherit" }}>
            <Icon name="refresh" size={12} /> Retry
          </button>
        )}
      </div>
    </div>
  );
}

function SyncPanel({ syncEnabled, syncBusy, syncError, enableSync, disableSync }) {
  const [open, setOpen] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [localError, setLocalError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setLocalError(null);
    if (passphrase.length < 8) {
      setLocalError("Use at least 8 characters.");
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setLocalError("Passphrases don't match.");
      return;
    }
    try {
      await enableSync(passphrase);
      setOpen(false);
      setPassphrase("");
      setConfirmPassphrase("");
    } catch {
      // syncError from the hook is already shown below
    }
  }

  if (syncEnabled) {
    return (
      <button
        onClick={disableSync}
        title="Stop syncing this device (doesn't delete history already synced)"
        style={syncBtnStyle}
      >
        <Icon name="link" size={13} /> Synced
      </button>
    );
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} style={syncBtnStyle}>
        <Icon name="lock" size={13} /> Not synced
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} style={{
      display: "flex", flexDirection: "column", gap: 8,
      background: "var(--card)", border: "1px solid var(--border)",
      borderRadius: 10, padding: 12, fontSize: 12, minWidth: 240,
    }}>
      <div style={{ color: "var(--muted)", lineHeight: 1.4 }}>
        Create (or, on a device that already has sync, re-enter) your sync
        passphrase. It's never sent anywhere — only your encrypted chat
        blobs and a key wrapped by it are. If this device has local-only
        history and another device already syncs, that local history will
        be replaced by the synced history.
      </div>
      <input
        type="password" placeholder="Sync passphrase" value={passphrase}
        onChange={(e) => setPassphrase(e.target.value)}
        style={syncInputStyle}
      />
      <input
        type="password" placeholder="Confirm passphrase" value={confirmPassphrase}
        onChange={(e) => setConfirmPassphrase(e.target.value)}
        style={syncInputStyle}
      />
      {(localError || syncError) && (
        <div style={{ color: "#e11d48" }}>{localError || syncError}</div>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" disabled={syncBusy} style={{ ...syncBtnStyle, flex: 1, background: "var(--accent)", color: "var(--accent-ink)", border: "none" }}>
          {syncBusy ? "Working..." : "Enable sync"}
        </button>
        <button type="button" onClick={() => setOpen(false)} style={{ ...syncBtnStyle, flex: 1 }}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const syncBtnStyle = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5,
  fontSize: 12, fontWeight: 600, color: "var(--muted)",
  background: "var(--card)", border: "1px solid var(--border)",
  borderRadius: 8, padding: "8px 12px", cursor: "pointer",
};

const syncInputStyle = {
  fontSize: 13, color: "var(--text)", background: "var(--bg)",
  border: "1px solid var(--border)", borderRadius: 8, padding: "8px 10px",
};

// Rendered inside the floating AssistantWidget panel, which sets its size.
export default function Assistant({ onActionsTaken, onClose, wide, onToggleWide }) {
  const {
    messages, loaded, sending, error, sendMessage, stopReply, resetConversation,
    syncEnabled, syncBusy, syncError, enableSync, disableSync,
  } = useAssistant();
  const [input, setInput] = useState("");
  const [showQuick, setShowQuick] = useState(false);
  const [showKnows, setShowKnows] = useState(false);
  const [waited, setWaited] = useState(0);
  const listRef = useRef(null);
  const quick = useQuickQuestions();
  const [proNext, setProNext] = useState(false);      // the next message goes to Aurora Pro
  const [sendingPro, setSendingPro] = useState(false);
  const [offer, setOffer] = useState(null);           // a big question waiting for "Pro or standard?"

  // "Thinking… 4s": a reply that uses the AI can take a while.
  useEffect(() => {
    if (!sending) { setWaited(0); return; }
    const started = Date.now();
    const t = setInterval(() => setWaited(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, [sending]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, sending]);

  async function handleSend(text, { decided = null } = {}) {
    const value = (text ?? input).trim();
    if (!value || sending) return;
    // A big question: Aurora offers Pro first, and the user decides.
    if (decided === null && !proNext && quick.proAllowed && text === undefined
        && needsPro(value, [...quick.common, ...quick.yours.map(q => q.text)])) {
      setOffer(value);
      return;
    }
    setOffer(null);
    setInput("");
    setShowQuick(false);
    const usePro = decided === "pro" || (proNext && quick.proAllowed);
    setProNext(false);                  // Pro is chosen per message
    setSendingPro(usePro);
    const data = await sendMessage(value, usePro ? { pro: true } : undefined);
    if (data?.actions?.length && onActionsTaken) onActionsTaken(data.actions);
    quick.load();                       // a question asked again may now be one of "yours"
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="aurora" style={{
      display:       "flex",
      flexDirection: "column",
      height:        "100%",
      boxSizing:     "border-box",
      position:      "relative",
    }}>
      {showKnows && <KnowsPanel onClose={() => setShowKnows(false)} />}
      {/* ── Header ── */}
      <div style={{
        display:        "flex",
        alignItems:     "flex-start",
        justifyContent: "space-between",
        flexWrap:       "wrap",
        gap:            8,
        marginBottom:   12,
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "var(--text)", display: "flex", alignItems: "center", gap: 8 }}>
            <AuroraLogo size={26} /> Aurora
          </h2>
          <p className="aurora-sub" style={{ margin: "2px 0 0", fontSize: 12, color: "var(--muted)" }}>
            Your personal assistant: money, plans and decisions.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}>
          <SyncPanel
            syncEnabled={syncEnabled}
            syncBusy={syncBusy}
            syncError={syncError}
            enableSync={enableSync}
            disableSync={disableSync}
          />
          <button onClick={() => setShowKnows(true)} style={syncBtnStyle} title="What Aurora knows about you"
            aria-label="What Aurora knows about you">
            <Icon name="user" size={14} />
          </button>
          {messages.length > 0 && (
            <button onClick={resetConversation} style={syncBtnStyle}>
              New chat
            </button>
          )}
          {onToggleWide && (
            <button className="aurora-wide-btn" onClick={onToggleWide} aria-label={wide ? "Make Aurora smaller" : "Make Aurora bigger"}
              title={wide ? "Smaller" : "Bigger, for big tables"} style={syncBtnStyle}>
              <Icon name={wide ? "minimize" : "maximize"} size={14} />
            </button>
          )}
          {onClose && (
            <button onClick={onClose} aria-label="Close Aurora" style={syncBtnStyle}>
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
      </div>

      {/* ── Message list ── */}
      <div
        ref={listRef}
        className="aurora-list"
        style={{
          flex:         1,
          overflowY:    "auto",
          background:   "var(--bg)",
          border:       "1px solid var(--border)",
          borderRadius: 12,
          marginBottom: 10,
        }}
      >
        {!loaded ? (
          <div style={{ color: "var(--muted)", fontSize: 13, textAlign: "center", padding: 40 }}>
            Loading conversation...
          </div>
        ) : messages.length === 0 ? (
          <div style={{ padding: "24px 8px" }}>
            <Heads onAsk={handleSend} />
            <div style={{ color: "var(--muted)", fontSize: 14, marginBottom: 14, textAlign: "center" }}>
              <AuroraLogo size={56} style={{ margin: "0 auto 10px" }} />Hi! I'm Aurora. Ask me anything about your money, or think a decision through with me:
            </div>
            <div style={{ maxWidth: 420, margin: "0 auto" }}>
              <QuickList yours={quick.yours} common={quick.common} onAsk={handleSend} onHide={quick.hide} />
            </div>
          </div>
        ) : (
          <>
            {messages.map((m, i) => (
              <MessageBubble key={m.id} message={m} canRetry={i === messages.length - 1 && !sending}
                onRetry={async text => {
                  const data = await sendMessage(text, { retry: true });
                  if (data?.actions?.length && onActionsTaken) onActionsTaken(data.actions);
                }}
                onAskAi={i === messages.length - 1 && !sending ? async text => {
                  const data = await sendMessage(text, { forceAi: true });
                  if (data?.actions?.length && onActionsTaken) onActionsTaken(data.actions);
                } : undefined}
                onAskPro={quick.proAllowed && i === messages.length - 1 && !sending ? async text => {
                  setSendingPro(true);
                  const data = await sendMessage(text, { pro: true, reask: true });
                  if (data?.actions?.length && onActionsTaken) onActionsTaken(data.actions);
                } : undefined} />
            ))}
            {sending && (
              <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 14 }}>
                <div style={{
                  padding:      "10px 14px",
                  borderRadius: "14px 14px 14px 2px",
                  background:   "var(--card)",
                  border:       "1px solid var(--border)",
                  color:        "var(--muted)",
                  fontSize:     14,
                }}>
                  {sendingPro ? "Aurora Pro is thinking…" : "Thinking…"}{waited >= 3 ? ` ${waited}s` : ""}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {error && (
        <div style={{ fontSize: 12, color: "#e11d48", marginBottom: 8 }}>
          {error}
        </div>
      )}

      {/* ── Quick questions, any time ── */}
      {messages.length > 0 && showQuick && (
        <div style={{ maxHeight: "45vh", overflowY: "auto", marginBottom: 10, padding: 10, borderRadius: 12,
                      border: "1px solid var(--border)", background: "var(--bg)" }}>
          <QuickList yours={quick.yours} common={quick.common} onAsk={handleSend} onHide={quick.hide} />
        </div>
      )}

      {/* ── Input ── */}
      {offer && !sending && (
        <div role="dialog" aria-label="Use Aurora Pro?"
          style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8, padding: "10px 12px",
                   borderRadius: 12, border: `1px solid color-mix(in srgb, ${PRO} 35%, transparent)`,
                   background: `color-mix(in srgb, ${PRO} 8%, transparent)` }}>
          <AuroraLogo size={26} pro title="Aurora Pro" />
          <div style={{ flex: "1 1 160px", minWidth: 0, fontSize: 12.5, lineHeight: 1.4, color: "var(--text)" }}>
            <strong>This looks like a big one.</strong> Aurora Pro gives a deeper, more careful answer. It costs a bit more.
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" onClick={() => handleSend(offer, { decided: "pro" })}
              style={{ fontSize: 12, fontWeight: 700, color: "#fff", background: PRO, border: "none", borderRadius: 8,
                       padding: "7px 11px", minHeight: 34, cursor: "pointer", fontFamily: "inherit" }}>Use Pro</button>
            <button type="button" onClick={() => handleSend(offer, { decided: "standard" })}
              style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", background: "var(--card)", border: "1px solid var(--border)",
                       borderRadius: 8, padding: "7px 11px", minHeight: 34, cursor: "pointer", fontFamily: "inherit" }}>Standard</button>
          </div>
        </div>
      )}
      {(messages.length > 0 || quick.proAllowed) && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
          {messages.length > 0 && (
            <button type="button" onClick={() => setShowQuick(v => !v)} aria-expanded={showQuick} aria-label="Quick questions"
              title="Quick questions: free answers from your own figures"
              style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, minHeight: 32,
                       color: showQuick ? "var(--accent-ink)" : "var(--accent-text)", background: showQuick ? "var(--accent)" : "transparent",
                       border: "1px solid var(--border)", borderRadius: 999, padding: "4px 11px", cursor: "pointer", fontFamily: "inherit" }}>
              <Icon name="zap" size={12} /> Quick
            </button>
          )}
          {quick.proAllowed && (
            <button type="button" onClick={() => setProNext(v => !v)} aria-pressed={proNext}
              title="Aurora Pro uses a stronger model for better plans and advice. It costs more, so it's only for the next message."
              style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, minHeight: 32,
                       color: proNext ? "#fff" : PRO, background: proNext ? PRO : "transparent",
                       border: `1px solid ${proNext ? PRO : `color-mix(in srgb, ${PRO} 40%, transparent)`}`,
                       borderRadius: 999, padding: "4px 11px", cursor: "pointer", fontFamily: "inherit" }}>
              <Icon name="sparkles" size={12} /> Pro {proNext ? "on" : "off"}
            </button>
          )}
          {proNext && <span style={{ fontSize: 11, color: "var(--muted)", minWidth: 0 }}>Next message only · costs more</span>}
        </div>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        <textarea
          value={input}
          onChange={(e) => { setInput(e.target.value); if (offer) setOffer(null); }}
          onKeyDown={handleKeyDown}
          placeholder={proNext ? "Ask Aurora Pro…" : "Ask anything, or: coffee 4.50"}
          rows={1}
          style={{
            flex:         1,
            minWidth:     0,
            resize:       "none",
            fontFamily:   "inherit",
            fontSize:     16,
            color:        "var(--text)",
            background:   "var(--card)",
            border:       proNext ? `1px solid ${PRO}` : "1px solid var(--border)",
            borderRadius: 10,
            padding:      "12px 14px",
            outline:      "none",
          }}
        />
        {sending ? (
          <button onClick={stopReply} aria-label="Stop the reply"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14, fontWeight: 600, color: "var(--text)",
                     background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, padding: "0 16px",
                     cursor: "pointer", fontFamily: "inherit" }}>
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 2, background: "currentColor" }} /> Stop
          </button>
        ) : (
          <button
            onClick={() => handleSend()}
            disabled={!input.trim()}
            style={{
              fontSize:     14,
              fontWeight:   600,
              color:        "var(--accent-ink)",
              background:   !input.trim() ? "var(--faint)" : "var(--accent)",
              border:       "none",
              borderRadius: 10,
              padding:      "0 20px",
              cursor:       !input.trim() ? "default" : "pointer",
            }}
          >
            Send
          </button>
        )}
      </div>
    </div>
  );
}
