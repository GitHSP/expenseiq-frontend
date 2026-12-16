import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";
import Icon from "./Icon";

// Investments page: was each premium, instalment and deposit really paid?
// Each due date is checked against the imported statements (rupee ones against
// Transfers to India). Reads only.
const eyebrow = { fontSize: 11, fontWeight: 600, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px" };
const STATUS = {
  paid:      { label: "Paid",      icon: "check",          bg: "var(--pos-bg)",  border: "var(--pos-border)",  color: "var(--pos-text)" },
  different: { label: "Different", icon: "warning", bg: "var(--warn-bg)", border: "var(--warn-border)", color: "var(--warn-text)" },
  missing:   { label: "Not found", icon: "x",              bg: "var(--neg-bg)",  border: "var(--neg-border)",  color: "var(--neg-text)" },
  waiting:   { label: "Waiting",   icon: "clock",          bg: "var(--subtle)",  border: "var(--border)",      color: "var(--muted)" },
};
const SYM = { CAD: "$", INR: "₹", USD: "US$" };
const money = (v, cur) => `${SYM[cur] || ""}${Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function Chip({ p, cur }) {
  const s = STATUS[p.status];
  const tip = p.status === "paid" || p.status === "different"
    ? `Due ${day(p.due)} · paid ${money(p.amount, cur)} on ${day(p.paid_on)}${p.where ? ` from ${p.where}` : ""}${p.description ? ` (${p.description})` : ""}`
    : p.status === "missing" ? `Due ${day(p.due)}: no ${money(p.expected, cur)} payment found in your statements`
    : `Due ${day(p.due)}: no statement covers this date yet`;
  return (
    <span title={tip} aria-label={`${day(p.due)}: ${s.label}. ${tip}`}
      style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "3px 8px", borderRadius: 999, fontSize: 11,
               fontWeight: 600, background: s.bg, border: `1px solid ${s.border}`, color: s.color, whiteSpace: "nowrap" }}>
      <Icon name={s.icon} size={11} /> {day(p.due)}
    </span>
  );
}

export default function PremiumCheck() {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => { financialPlannerAPI.getPremiumCheck().then(setD).catch(() => {}); }, []);
  if (!d || !d.investments.length) return null;

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div>
          <div style={eyebrow}>Payments check</div>
          <div style={{ fontSize: 15, fontWeight: 700, marginTop: 4, color: d.issues ? "var(--warn-text)" : "var(--text)" }}>
            {d.issues ? `${d.issues} to look at` : "Everything found in your statements"}
          </div>
          <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 2 }}>
            Premiums, instalments and deposits since {day(d.since)}, matched against your imported statements.
          </div>
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        {d.investments.map(i => {
          const bad = i.payments.filter(p => p.status === "missing" || p.status === "different");
          return (
            <div key={i.id} style={{ padding: "10px 0", borderTop: "1px solid var(--border)" }}>
              <button className="btn-ghost" onClick={() => setOpen(o => (o === i.id ? null : i.id))} aria-expanded={open === i.id}
                style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: 0, textAlign: "left" }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>
                  {i.name}
                  <span style={{ fontWeight: 400, color: "var(--muted)" }}> · {money(i.payment, i.currency)} {i.frequency.replace("_", "-")}</span>
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600,
                               color: bad.length ? "var(--warn-text)" : "var(--pos-text)", whiteSpace: "nowrap" }}>
                  {bad.length ? `${bad.length} to check` : i.paid ? "All paid" : "Nothing to check yet"}
                  <Icon name={open === i.id ? "chevron-up" : "chevron-down"} size={13} />
                </span>
              </button>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                {i.payments.map(p => <Chip key={p.due} p={p} cur={i.currency} />)}
              </div>
              {open === i.id && (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, marginTop: 8, fontVariantNumeric: "tabular-nums" }}>
                  <tbody>
                    {i.payments.map(p => (
                      <tr key={p.due}>
                        <td style={{ padding: "3px 10px 3px 0", color: "var(--muted)", whiteSpace: "nowrap" }}>{day(p.due)}</td>
                        <td style={{ padding: "3px 10px 3px 0", color: STATUS[p.status].color, fontWeight: 600 }}>{STATUS[p.status].label}</td>
                        <td style={{ padding: "3px 10px 3px 0", color: "var(--text)" }}>
                          {p.paid_on ? `${day(p.paid_on)}${p.where ? ` · ${p.where}` : ""}` : p.status === "missing" ? "No matching payment" : "No statement yet"}
                        </td>
                        <td style={{ padding: "3px 0", textAlign: "right", whiteSpace: "nowrap", color: "var(--text)" }}>
                          {p.amount ? money(p.amount, i.currency) : <span style={{ color: "var(--muted)" }}>{money(p.expected, i.currency)}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 8 }}>
        "Waiting" means that month's statement isn't imported yet. Rupee payments are checked against Transfers to India.
      </div>
    </div>
  );
}
