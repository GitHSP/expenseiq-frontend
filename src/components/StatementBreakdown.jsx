import { useEffect, useState } from "react";
import Icon from "./Icon";
import { accountsAPI } from "../utils/api";

// One month straight from the uploaded statements, across every account:
// spending by category, sent abroad, interest and fees (all counted), then
// card payments from the bank (counted; card purchases are under Cards), own
// transfers (not spending), and money in.

const monthName = ym => new Date(`${ym}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const num = v => parseFloat(v) || 0;

export default function StatementBreakdown({ fmt }) {
  const [month, setMonth] = useState(null);
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState({});            // "section:group" -> shown

  useEffect(() => {
    let live = true;
    accountsAPI.breakdown(month).then(d => { if (live) { setData(d); setErr(""); } })
      .catch(() => { if (live) setErr("Couldn't load your statements."); });
    return () => { live = false; };
  }, [month]);

  if (err && !data) return <div className="card" style={{ marginBottom: 16, fontSize: 13, color: "#dc2626" }}>{err}</div>;
  if (!data) return <div className="card" style={{ marginBottom: 16, fontSize: 13, color: "var(--muted2)" }}>Loading your statements...</div>;
  if (!data.months.length) return null;

  const i = data.months.indexOf(data.month);
  const older = data.months[i + 1], newer = i > 0 ? data.months[i - 1] : null;
  const arrow = (to, name, label) => (
    <button className="btn-ghost" disabled={!to} onClick={() => setMonth(to)} aria-label={label}
      style={{ padding: "6px 8px", minWidth: 36, minHeight: 36, opacity: to ? 1 : 0.35 }}>
      <Icon name={name} size={16} />
    </button>
  );
  const left = num(data.left);

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <div className="card-title" style={{ marginBottom: 0 }}>From your statements</div>
          <div style={{ fontSize: 12, color: "var(--muted2)" }}>Every account and card, each charge once</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {arrow(older, "chevron-left", "Earlier month")}
          <span style={{ fontSize: 14, fontWeight: 700, minWidth: 120, textAlign: "center" }}>{monthName(data.month)}</span>
          {arrow(newer, "chevron-right", "Later month")}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 12 }}>
        {[["Spent", data.spent, "var(--text)"], ["Income", data.income, "#059669"],
          [left >= 0 ? "Left over" : "Short", Math.abs(left), left >= 0 ? "#059669" : "#dc2626"]].map(([label, v, color]) => (
          <div key={label} style={{ background: "var(--subtle)", border: "1px solid var(--subtle2)", borderRadius: 10, padding: "10px 8px", minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: "var(--muted2)" }}>{label}</div>
            <div style={{ fontSize: 16, fontWeight: 800, color, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{fmt(v)}</div>
          </div>
        ))}
      </div>

      {data.sections.filter(s => s.groups.length).map(s => (
        <div key={s.key} style={{ marginTop: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
            <div style={{ minWidth: 0 }}>
              <span style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.4px", color: "var(--muted2)" }}>{s.title}</span>
              {!s.counted && s.key !== "in" && <span style={{ fontSize: 11, color: "var(--muted2)", marginLeft: 6 }}>· not spending</span>}
            </div>
            <span style={{ fontSize: 15, fontWeight: 800, whiteSpace: "nowrap" }}>{fmt(s.total)}</span>
          </div>
          {s.note && <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 1 }}>{s.note}</div>}
          {s.groups.map(g => {
            const id = `${s.key}:${g.name}`;
            const shown = open[id];
            return (
              <div key={g.name} style={{ borderTop: "1px solid var(--subtle2)", marginTop: 6 }}>
                <button onClick={() => g.items.length && setOpen(o => ({ ...o, [id]: !o[id] }))} aria-expanded={!!shown}
                  style={{ width: "100%", display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", padding: "8px 0",
                           background: "none", border: "none", color: "var(--text)", fontFamily: "inherit", textAlign: "left",
                           cursor: g.items.length ? "pointer" : "default", touchAction: "manipulation" }}>
                  <span style={{ minWidth: 0, fontSize: 14, fontWeight: 600, overflowWrap: "anywhere" }}>
                    {g.name}{g.count ? <span style={{ fontSize: 12, fontWeight: 400, color: "var(--muted2)" }}> · {g.count}</span> : null}
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: num(g.total) < 0 ? "#059669" : "var(--text)" }}>{fmt(g.total)}</span>
                    {g.items.length > 0 && <Icon name={shown ? "chevron-up" : "chevron-down"} size={14} />}
                  </span>
                </button>
                {shown && (
                  <div style={{ paddingBottom: 6 }}>
                    {g.items.map(t => (
                      <div key={t.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "5px 0 5px 10px", fontSize: 13 }}>
                        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                          {t.title}
                          <span style={{ display: "block", fontSize: 11, color: "var(--muted2)" }}>{shortDate(t.date)} · {t.account}</span>
                        </span>
                        <span style={{ whiteSpace: "nowrap", fontWeight: 600 }}>{fmt(t.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}

      <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 14, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
        {fmt(data.bank_out)} left your bank accounts this month (spending, card payments and transfers).
        {!data.statements_only && " Income here is pay, benefits and anything you saved as income."}
      </div>
    </div>
  );
}
