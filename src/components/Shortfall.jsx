import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";
import Icon from "./Icon";

// "What if I don't have enough next month?": the bank balance going below zero in
// the next 45 days, and ways to cover it, each tried on a copy of the cash flow
// (backend financial_planner/shortfall.py). Nothing changes until one is picked;
// a picked one changes that month of the Planner only, with Undo.
const n = v => parseFloat(v) || 0;
const money = v => `${n(v) < 0 ? "-" : ""}$${Math.abs(n(v)).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const monthName = ym => new Date(`${ym}-15T12:00:00`).toLocaleDateString("en-US", { month: "long" });

export function ShortfallOptions({ data, onChange, compact = false }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  if (!data) return null;
  const s = data.short;
  const pick = async (o) => {
    setBusy(o.kind); setError("");
    try { onChange(await financialPlannerAPI.fixShortfall(o.month, o.changes)); } catch (e) { setError(e.message || "Couldn't save it."); }
    setBusy(null);
  };
  const undo = async (c) => {
    setBusy(c.id); setError("");
    try { onChange(await financialPlannerAPI.undoShortfallFix(c.id)); } catch (e) { setError(e.message || "Couldn't undo it."); }
    setBusy(null);
  };
  return (
    <div>
      {s && (
        <>
          {!compact && (
            <div style={{ fontSize: 13, color: "var(--text)", lineHeight: 1.5 }}>
              Your bank balance could go below zero on <b>{day(s.date)}</b> ({s.label}), lowest <b style={{ color: "var(--neg-text)" }}>{money(s.lowest)}</b> on {day(s.lowest_date)}.
              You'd need about <b>{money(s.gap)}</b> more by then.
            </div>
          )}
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px", margin: "12px 0 6px" }}>
            Ways to cover it
          </div>
          {data.options.length === 0 && <div style={{ fontSize: 12, color: "var(--muted)" }}>Nothing in the Planner can be moved to cover this; look at spending or a transfer from savings.</div>}
          {data.options.map(o => (
            <div key={o.kind} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10,
                                       padding: "8px 0", borderTop: "1px solid var(--border)" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>{o.label}</div>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>
                  {o.pays_less && n(o.pays_less) - n(o.frees) >= 1
                    ? <>Pays {money(o.pays_less)} less that month; your lowest balance rises {money(o.frees)} ·{" "}</>
                    : <>Frees {money(o.frees)} ·{" "}</>}
                  <span style={{ color: o.covers ? "var(--pos-text)" : "var(--warn-text)", fontWeight: 600 }}>
                    {o.covers ? "covers it" : `not enough alone (lowest ${money(o.lowest_after ?? -(n(s.gap) - n(o.frees)))})`}
                  </span>
                  {o.fund_left && ` · leaves ${money(o.fund_left)} in the fund`}
                </div>
                {o.how && <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{o.how}</div>}
              </div>
              {o.can_apply && (
                <button className={o.covers ? "btn-primary" : "btn-secondary"} disabled={!!busy} onClick={() => pick(o)}
                  style={{ padding: "5px 12px", fontSize: 12, whiteSpace: "nowrap" }}>
                  {busy === o.kind ? "Saving…" : "Use this"}
                </button>
              )}
            </div>
          ))}
        </>
      )}
      {data.changes.length > 0 && (
        <div style={{ marginTop: s ? 12 : 0 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 6 }}>
            Changed for one month
          </div>
          {data.changes.map(c => (
            <div key={c.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "4px 0" }}>
              <span style={{ fontSize: 12, color: "var(--text)" }}>{monthName(c.month)}: {c.label}</span>
              <button className="btn-ghost" disabled={!!busy} onClick={() => undo(c)} style={{ fontSize: 12, padding: "3px 8px" }}>
                {busy === c.id ? "…" : "Undo"}
              </button>
            </div>
          ))}
        </div>
      )}
      {error && <div style={{ fontSize: 12, color: "var(--neg-text)", marginTop: 6 }}>{error}</div>}
    </div>
  );
}

// A card for Cash flow and Upcoming: shown when it's going to run short, or a month has been changed.
export default function Shortfall({ onChanged }) {
  const [data, setData] = useState(null);
  useEffect(() => { financialPlannerAPI.getShortfall().then(setData).catch(() => {}); }, []);
  if (!data || (!data.short && !data.changes.length)) return null;
  const update = d => { setData(d); onChanged && onChanged(); };
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
        <Icon name={data.short ? "warning" : "check-circle"} size={16} style={{ color: data.short ? "var(--warn-text)" : "var(--pos-text)" }} />
        <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>
          {data.short ? `Running short in the next ${Math.round((new Date(data.until) - new Date(data.today)) / 86400000)} days` : "No shortfall ahead"}
        </div>
      </div>
      <ShortfallOptions data={data} onChange={update} />
    </div>
  );
}
