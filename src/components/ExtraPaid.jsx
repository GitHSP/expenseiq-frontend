import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";

// "Did I pay extra?": this month, card by card, what the Planner planned, what was
// paid (ticked at the amount paid, plus extra payments outside the plan), the extra,
// and whether the bank statements show it. "Paid extra" lowers the balance now.

const eyebrow = { fontSize: 11, fontWeight: 600, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px" };
const CHECK = {
  matches: { text: "On your statements ✓", color: "#059669" },
  differs: { text: "Statements show a different amount", color: "#dc2626" },
  waiting: { text: "Not on your statements yet", color: "var(--muted2)" },
};

export default function ExtraPaid({ fmt, toCAD = v => v, refreshKey, onChanged = () => {} }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(null);           // debt_id with the "Paid extra" box open
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    financialPlannerAPI.getExtraPaid().then(d => { if (live) setData(d); }).catch(() => {});
    return () => { live = false; };
  }, [refreshKey]);
  if (!data || (!data.debts.length && !(data.statements || []).length)) return null;

  async function save(debtId) {
    const cad = toCAD(amount);
    if (!(Number(cad) > 0)) { setErr("Type an amount, like 100."); return; }
    setBusy(true); setErr("");
    try { setData(await financialPlannerAPI.addExtraPaid({ debt_id: debtId, amount: cad })); setAdding(null); setAmount(""); onChanged(); }
    catch (e) { setErr(e.message || "Couldn't save it."); }
    finally { setBusy(false); }
  }
  async function remove(id) {
    setBusy(true); setErr("");
    try { setData(await financialPlannerAPI.removeExtraPaid(id)); onChanged(); }
    catch (e) { setErr(e.message || "Couldn't remove it."); }
    finally { setBusy(false); }
  }

  const extra = Number(data.extra);
  const sign = v => (v > 0 ? "+" : v < 0 ? "−" : "") + fmt(Math.abs(v));
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        style={{ all: "unset", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, width: "100%" }}>
        <span>
          <span style={eyebrow}>Did I pay extra?</span>
          <span style={{ display: "block", fontSize: 14, marginTop: 4 }}>
            Planned <b>{fmt(Number(data.planned))}</b> · paid <b>{fmt(Number(data.paid))}</b>
            {extra !== 0 && <> · <b style={{ color: extra > 0 ? "#059669" : "#dc2626" }}>{sign(extra)} {extra > 0 ? "extra" : "less"}</b></>}
            {Number(data.still_to_pay) > 0 && <> · {fmt(Number(data.still_to_pay))} still to pay</>}
          </span>
          {Number(data.this_year.extra) > 0 && (
            <span style={{ display: "block", fontSize: 12, color: "var(--muted2)", marginTop: 2 }}>
              {fmt(Number(data.this_year.extra))} extra this year
            </span>
          )}
        </span>
        <span style={{ fontSize: 12, color: "var(--muted2)" }}>{open ? "Hide" : "By card"}</span>
      </button>

      {/* New card statements against what the Planner expected */}
      {(data.statements || []).map(c => {
        const color = c.lower ? "#059669" : "#d97706";
        return (
          <div key={c.id} role="note" style={{ marginTop: 10, padding: "8px 10px", borderRadius: 10, fontSize: 12.5, lineHeight: 1.45,
                                               background: `color-mix(in srgb, ${color} 9%, transparent)`,
                                               border: `1px solid color-mix(in srgb, ${color} 30%, transparent)` }}>
            <div style={{ fontWeight: 700, color }}>
              {c.lower ? "↓ " : "↑ "}{c.name}: {fmt(Math.abs(Number(c.difference)))} {c.lower ? "lower" : "higher"} than the Planner expected
            </div>
            <div style={{ color: "var(--text)", marginTop: 2 }}>
              {c.last != null
                ? <>Previous balance <b>{fmt(Number(c.last))}</b> → new balance <b>{fmt(Number(c.actual))}</b>
                    {Math.abs(Number(c.change)) >= 1 && (
                      <b style={{ color: Number(c.change) > 0 ? "#d97706" : "#059669" }}>
                        {" "}({Number(c.change) > 0 ? "up" : "down"} {fmt(Math.abs(Number(c.change)))})
                      </b>
                    )}</>
                : <>New balance <b>{fmt(Number(c.actual))}</b></>}
              {" "}· statement to {c.period_end}
            </div>
            <div style={{ color: "var(--muted2)", marginTop: 2 }}>
              Planner expected {fmt(Number(c.expected))}
              {c.last != null && <>: previous balance − planned payment {fmt(Number(c.planned))}
                {Number(c.expected_interest) > 0 && <> + a month's interest {fmt(Number(c.expected_interest))}</>}</>}
            </div>
            <div style={{ color: "var(--text)", marginTop: 2 }}>
              Paid on it {fmt(Number(c.paid))} (planned {fmt(Number(c.planned))})
              {Number(c.extra_paid) > 0 && <b style={{ color: "#059669" }}> · {fmt(Number(c.extra_paid))} extra</b>}
              {c.purchases == null
                ? Number(c.spent) > 0 && <> · spending and interest {fmt(Number(c.spent))}</>
                : [["purchases", c.purchases], ["interest", c.interest], ["fees", c.fees]].filter(([, v]) => Number(v) > 0)
                    .map(([k, v]) => <span key={k}> · {k} {fmt(Number(v))}</span>)}
            </div>
            {Number(c.new_extra) > 0 && (
              <div style={{ color: "var(--muted2)", marginTop: 2 }}>
                {fmt(Number(c.new_extra))} of that extra wasn't noted before, so it's added to this year's extra.
              </div>
            )}
          </div>
        );
      })}

      {open && (
        <div style={{ marginTop: 10 }}>
          {data.debts.map(d => {
            const x = Number(d.extra);
            return (
              <div key={d.debt_id} style={{ padding: "10px 0", borderTop: "1px solid var(--subtle2)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{d.name}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: x > 0 ? "#059669" : x < 0 ? "#dc2626" : "var(--muted2)" }}>
                    {x !== 0 ? `${sign(x)} ${x > 0 ? "extra" : "less"}` : "as planned"}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 2 }}>
                  Planned {fmt(Number(d.planned))} · paid {fmt(Number(d.paid))}
                  {Number(d.still_to_pay) > 0 && ` · ${fmt(Number(d.still_to_pay))} still to pay`}
                </div>
                {d.check && (
                  <div style={{ fontSize: 12, marginTop: 2, color: CHECK[d.check].color }}>
                    {CHECK[d.check].text}
                    {d.check === "differs" && ` (${fmt(Number(d.on_statements))} found)`}
                    {d.check === "waiting" && d.statements_to && ` (statements go to ${d.statements_to})`}
                  </div>
                )}
                {d.items.filter(i => i.kind === "extra").map(i => (
                  <div key={i.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, marginTop: 4 }}>
                    <span>{i.label} · {i.date}</span>
                    <span>
                      {fmt(Number(i.paid))}{" "}
                      <button type="button" className="btn-ghost" style={{ padding: "2px 6px", fontSize: 12 }} disabled={busy}
                        onClick={() => remove(i.id)} aria-label={`Remove ${i.label}`}>Remove</button>
                    </span>
                  </div>
                ))}
                {adding === d.debt_id ? (
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                    <input className="input" type="number" min="0" step="0.01" inputMode="decimal" placeholder="Amount"
                      value={amount} onChange={e => setAmount(e.target.value)} aria-label={`Extra paid on ${d.name}`} style={{ width: 120 }} autoFocus />
                    <button className="btn-primary" style={{ padding: "8px 14px" }} disabled={busy} onClick={() => save(d.debt_id)}>
                      {busy ? "Saving..." : "Save"}
                    </button>
                    <button className="btn-secondary" style={{ padding: "8px 14px" }} onClick={() => { setAdding(null); setErr(""); }}>Cancel</button>
                  </div>
                ) : (
                  <button type="button" className="btn-secondary" style={{ padding: "5px 10px", fontSize: 12, marginTop: 8 }}
                    onClick={() => { setAdding(d.debt_id); setAmount(""); setErr(""); }}>+ Paid extra</button>
                )}
              </div>
            );
          })}
          {err && <div style={{ fontSize: 12, color: "#dc2626", marginTop: 6 }}>{err}</div>}
          <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 8 }}>
            "Paid extra" is for money paid outside the plan; it lowers the balance now, and the next statement sets the exact one.
          </div>
        </div>
      )}
    </div>
  );
}
