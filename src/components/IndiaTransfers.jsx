import { useEffect, useState } from "react";
import Icon from "./Icon";
import { financialPlannerAPI } from "../utils/api";

// Planner → Cash flow: every payment in rupees, gathered into one or two
// international transfers a month, each sent on a payday early enough to
// arrive before what it covers is due. Backend: financial_planner/india.py.

const rupees = v => `₹${Math.round(parseFloat(v) || 0).toLocaleString("en-IN")}`;
const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const monthName = ym => new Date(`${ym}-01T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

function Transfer({ t, n, fmt, onSent, busy }) {
  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 12, flex: "1 1 220px", minWidth: 0 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
        {n ? `Transfer ${n}` : "One transfer"}
      </div>
      <div style={{ fontSize: 17, fontWeight: 800, margin: "4px 0 2px", color: t.late ? "#d97706" : "var(--text)" }}>
        {!t.send_on ? "Send today" : t.from_balance ? (t.late ? "Send today" : "Send now") : `Send ${day(t.send_on)}`}
      </div>
      <div style={{ fontSize: 12, color: "var(--muted2)", marginBottom: 8 }}>
        {t.late && !t.from_balance ? `payday · tight: ${t.covers[0].label} is due ${day(t.covers[0].due)}, use a fast transfer`
          : t.late ? `from your balance · due ${day(t.covers[0].due)}, so it may arrive a day or two late`
          : t.from_balance ? `from your balance, before ${day(t.send_by)}`
          : `payday · arrives in time (send by ${day(t.send_by)})`}
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.3px" }}>{rupees(t.total_inr)}</span>
        {t.total_cad && <span style={{ fontSize: 13, color: "var(--muted2)" }}>≈ {fmt(t.total_cad)}</span>}
      </div>
      {t.share != null && (
        <div style={{ marginTop: 6 }}>
          <div style={{ height: 5, borderRadius: 5, background: "var(--border)", overflow: "hidden" }}>
            <div style={{ width: `${Math.min(100, t.share * 100)}%`, height: "100%", background: t.share > 0.5 ? "#d97706" : "var(--accent)" }} />
          </div>
          <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 3 }}>{Math.round(t.share * 100)}% of that paycheque</div>
        </div>
      )}
      <div style={{ marginTop: 8, borderTop: "1px solid var(--subtle2)", paddingTop: 6 }}>
        {t.covers.map(c => (
          <div key={c.label + c.due} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, padding: "2px 0" }}>
            <span style={{ color: "var(--muted2)", minWidth: 0, overflowWrap: "anywhere" }}>{c.label} · due {day(c.due)}</span>
            <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{rupees(c.amount)}</span>
          </div>
        ))}
      </div>
      {onSent && (
        <button className="btn-secondary" disabled={busy} onClick={onSent}
          style={{ marginTop: 10, width: "100%", padding: "8px 10px", fontSize: 13, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
          <Icon name="check" size={14} /> {busy ? "Saving..." : "Mark as sent"}
        </button>
      )}
    </div>
  );
}

// What's already gone home this month: marked sent here, or ticked in the Planner.
function Sent({ m, fmt, onUndo, busy }) {
  if (!m.sent || !m.sent.length) return null;
  return (
    <div style={{ background: "var(--pos-bg)", border: "1px solid var(--pos-border)", borderRadius: 12, padding: 12, marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: "#059669", display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Icon name="check" size={14} color="#059669" /> Sent · {rupees(m.sent_total_inr)}
        </div>
        <button onClick={onUndo} disabled={busy}
          style={{ background: "transparent", border: "none", color: "var(--muted2)", fontSize: 12, cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}>
          Undo
        </button>
      </div>
      {m.sent.map(c => (
        <div key={c.label} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, padding: "2px 0", marginTop: 2 }}>
          <span style={{ color: "var(--muted2)", minWidth: 0, overflowWrap: "anywhere" }}>
            {c.label}{c.sent_on ? ` · sent ${day(c.sent_on)}` : ""}
          </span>
          <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{rupees(c.amount)}</span>
        </div>
      ))}
    </div>
  );
}

export default function IndiaTransfers({ fmt, getRate, onChanged = () => {} }) {
  const [d, setD] = useState(null);
  const [show, setShow] = useState({});
  const [busy, setBusy] = useState(null);
  const rate = getRate ? getRate("INR") : null;

  useEffect(() => {
    let live = true;
    financialPlannerAPI.indiaTransfers(rate).then(r => live && setD(r)).catch(() => live && setD(null));
    return () => { live = false; };
  }, [rate]);

  // Mark a transfer's payments sent (or undo): also ticks them in the Planner.
  async function mark(month, labels, undo = false) {
    setBusy(month);
    try {
      await financialPlannerAPI.indiaTransferSent(month, labels, undo);
      setD(await financialPlannerAPI.indiaTransfers(rate));
      onChanged();
    } catch { /* leave as it was */ }
    finally { setBusy(null); }
  }

  if (!d || !d.payments.length) return null;

  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <Icon name="send" size={16} color="var(--accent-text)" />
        <div className="card-title" style={{ margin: 0 }}>Transfers to India</div>
      </div>
      <div style={{ fontSize: 13, color: "var(--muted2)", lineHeight: 1.6, marginBottom: 12 }}>
        {d.payments.length} payments in rupees, {rupees(d.total_inr)} a month{d.total_cad ? ` (≈ ${fmt(d.total_cad)})` : ""}.
        Each transfer goes on a payday at least {d.lead_days} days before what it covers is due.
      </div>

      {d.months.map(m => {
        const pick = show[m.month] || m.recommended;
        const list = !m.one ? [] : pick === "two" && m.two ? m.two : [m.one];
        return (
          <div key={m.month} style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
              <div style={{ fontWeight: 700 }}>{monthName(m.month)}</div>
              {m.one && m.two && (
                <div style={{ display: "inline-flex", gap: 4, background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 8, padding: 3 }}>
                  {["one", "two"].map(k => (
                    <button key={k} onClick={() => setShow(s => ({ ...s, [m.month]: k }))} aria-pressed={pick === k}
                      style={{ background: pick === k ? "var(--accent)" : "transparent", color: pick === k ? "var(--accent-ink)" : "var(--muted2)",
                               border: "none", borderRadius: 6, padding: "5px 10px", fontWeight: 600, fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>
                      {k === "one" ? "1 transfer" : "2 transfers"}{m.recommended === k ? " ★" : ""}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Sent m={m} fmt={fmt} busy={busy === m.month} onUndo={() => mark(m.month, m.sent.map(c => c.label), true)} />
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {list.map((t, i) => <Transfer key={i} t={t} n={list.length > 1 ? i + 1 : 0} fmt={fmt}
                busy={busy === m.month} onSent={() => mark(m.month, t.covers.map(c => c.label))} />)}
            </div>
            <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 6 }}>
              {m.one
                ? <><strong style={{ color: "var(--text)" }}>{m.recommended === "two" ? "Recommended: 2 transfers." : "Recommended: 1 transfer."}</strong> {m.why}</>
                : m.why}
            </div>
          </div>
        );
      })}

      {d.no_due_day.length > 0 && (
        <div style={{ fontSize: 12, color: "var(--warn-text)" }}>
          No due day set for {d.no_due_day.join(", ")}, so it's counted with the first payment of the month. Add a due day in Recurring (or, for an RD or chit, check its start date in Invest) for a better plan.
        </div>
      )}
      <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 6 }}>
        Rupee amounts are what's due; the CAD figure uses today's rate{d.inr_per_cad ? ` (₹${d.inr_per_cad.toFixed(2)} per dollar)` : ""} and leaves out the transfer fee.
      </div>
    </div>
  );
}
