import { useEffect, useState } from "react";
import { backupAPI, expensesAPI } from "../utils/api";

// Follow the statements only: remove every expense and income entry that was
// typed in, and let the uploaded statements be the record (every bank deposit
// is income, except own transfers, refunds, roommates and friends). Shows what will happen first and
// downloads a backup before anything is removed.

const niceDate = iso => iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";

export default function StatementsOnly({ fmt, onChanged }) {
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState(null);

  useEffect(() => { expensesAPI.statementsOnly().then(setInfo).catch(() => setErr("Couldn't check your expenses.")); }, []);
  if (!info) return <div className="card" style={{ marginBottom: 12, fontSize: 13, color: err ? "#dc2626" : "var(--muted2)" }}>{err || "Checking your expenses..."}</div>;

  async function switchOn() {
    const n = info.typed_in, k = info.income_typed_in || 0;
    if (!window.confirm(`Remove ${n} typed-in expense${n === 1 ? "" : "s"} (${fmt(Number(info.typed_in_total))})` +
                        (k ? ` and ${k} typed-in income entr${k === 1 ? "y" : "ies"} (${fmt(Number(info.income_typed_in_total))})` : "") +
                        ` and follow your statements?\n\n` +
                        `A backup downloads first. Removing them can't be undone in the app.`)) return;
    setErr("");
    try {
      setBusy("Downloading a backup...");
      await backupAPI.download();
      setBusy("Switching...");
      const res = await expensesAPI.setStatementsOnly(true);
      setInfo(res); setDone(res); onChanged?.();
    } catch (e) { setErr(e.message || "Couldn't switch."); }
    finally { setBusy(""); }
  }

  async function countDeposits() {
    setBusy("Counting..."); setErr("");
    try { const res = await expensesAPI.countDeposits(); setInfo(res); setDone(res); onChanged?.(); }
    catch (e) { setErr(e.message || "Couldn't count them."); }
    finally { setBusy(""); }
  }

  async function switchOff() {
    if (!window.confirm("Stop following statements only? Temporary expenses will be kept for good.")) return;
    setBusy("Switching..."); setErr("");
    try { const res = await expensesAPI.setStatementsOnly(false); setInfo(res); setDone(null); onChanged?.(); }
    catch (e) { setErr(e.message || "Couldn't switch."); }
    finally { setBusy(""); }
  }

  const row = (label, value, note) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 0", borderTop: "1px solid var(--subtle2)" }}>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{label}</span>
        {note && <span style={{ display: "block", fontSize: 12, color: "var(--muted2)" }}>{note}</span>}
      </span>
      <span style={{ fontSize: 15, fontWeight: 800, whiteSpace: "nowrap" }}>{value}</span>
    </div>
  );

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Follow my statements only</div>
      {info.on ? (
        <>
          <div style={{ fontSize: 13, color: "var(--muted2)" }}>
            On{info.since ? ` since ${niceDate(info.since.slice(0, 10))}` : ""}. Expenses come from your uploaded statements. What you or Aurora add is
            temporary until the statement with it is uploaded, unless you tick "Not on a statement" (cash, abroad).
            Every bank deposit counts as income, except your own transfers, refunds, roommates and friends
            (add a "Money from a friend" rule under Accounts → Rules).
          </div>
          {done && (
            <div style={{ fontSize: 13, marginTop: 10, padding: "8px 10px", borderRadius: 8, background: "var(--accent-bg)" }}>
              Removed {done.removed} typed-in expense{done.removed === 1 ? "" : "s"} ({fmt(Number(done.removed_total))})
              {done.from_statements ? `, and ${done.from_statements} statement row${done.from_statements === 1 ? "" : "s"} (${fmt(Number(done.from_statements_total))}) took their place` : ""}.
              {done.income_removed ? ` Removed ${done.income_removed} typed-in income entr${done.income_removed === 1 ? "y" : "ies"}.` : ""}
              {done.deposits_to_income ? ` ${done.deposits_to_income} deposit${done.deposits_to_income === 1 ? "" : "s"} (${fmt(Number(done.deposits_to_income_total))}) now count as income.` : ""}
            </div>
          )}
          {info.deposits_to_income > 0 && (
            <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: 8, border: "1px solid var(--warn-border, var(--border))", background: "var(--warn-bg, var(--subtle))" }}>
              <div style={{ fontSize: 14, fontWeight: 700 }}>
                {info.deposits_to_income} bank deposit{info.deposits_to_income === 1 ? "" : "s"} not counted as income ({fmt(Number(info.deposits_to_income_total))})
              </div>
              <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 2 }}>
                Skipped as "already recorded" when the statement was uploaded, but that entry is gone now.
                Friends and roommates (your rules), refunds and own transfers stay out.
              </div>
              <button className="btn-primary" style={{ marginTop: 8, padding: "7px 14px", fontSize: 13 }} disabled={!!busy} onClick={countDeposits}>
                {busy || "Count them as income"}
              </button>
            </div>
          )}
          {done?.deposits_counted > 0 && (
            <div style={{ fontSize: 13, marginTop: 10, padding: "8px 10px", borderRadius: 8, background: "var(--accent-bg)" }}>
              {done.deposits_counted} deposit{done.deposits_counted === 1 ? "" : "s"} ({fmt(Number(done.deposits_counted_total))}) now count as income.
            </div>
          )}
          {info.pending > 0 && row("Temporary now", info.pending, "Waiting for their statement")}
          {info.typed_in - info.pending > 0 && row("Not on a statement", info.typed_in - info.pending, "Cash, abroad or other accounts: kept for good")}
          <button className="btn-secondary" style={{ marginTop: 12, padding: "8px 14px" }} disabled={!!busy} onClick={switchOff}>
            {busy || "Stop following statements only"}
          </button>
        </>
      ) : (
        <>
          <div style={{ fontSize: 13, color: "var(--muted2)", marginBottom: 6 }}>
            Your statements become the record. Expenses imported from statements stay.
          </div>
          {row("Typed-in expenses removed", info.typed_in,
               info.typed_in ? `${fmt(Number(info.typed_in_total))} · ${niceDate(info.first_date)} to ${niceDate(info.last_date)}` : "None")}
          {row("Taken over by a statement", info.from_statements,
               info.from_statements ? `${fmt(Number(info.from_statements_total))}: rows skipped as "Already recorded" become the expense, with your category` : "None")}
          {row("Not on any uploaded statement", info.not_on_a_statement,
               info.not_on_a_statement ? "Cash, abroad, other banks, or months not uploaded yet: these are gone" : "None")}
          {row("Typed-in income removed", info.income_typed_in || 0,
               info.income_typed_in ? fmt(Number(info.income_typed_in_total)) : "None")}
          {row("Bank deposits counted as income", info.deposits_to_income || 0,
               info.deposits_to_income ? `${fmt(Number(info.deposits_to_income_total))}: pay and e-transfers. Not own transfers, refunds, roommates or friends (set a "Money from a friend" rule first)` : "None")}
          <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 8 }}>
            After this, anything you or Aurora add counts right away as temporary, and the statement replaces it when it's uploaded.
          </div>
          <button className="btn-danger" style={{ marginTop: 12, padding: "9px 16px" }} disabled={!!busy} onClick={switchOn}>
            {busy || `Back up and switch${info.typed_in ? ` (remove ${info.typed_in})` : ""}`}
          </button>
        </>
      )}
      {err && <div style={{ fontSize: 12, color: "#dc2626", marginTop: 8 }}>{err}</div>}
    </div>
  );
}
