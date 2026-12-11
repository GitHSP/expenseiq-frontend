import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";

// Once the month's last paycheque is in: what has to be paid before the next
// one (by due date; cards and loans add a tip to pay 3 days before), next to
// what's in the bank.

const short = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function BeforePayday({ fmt, refreshKey, onOpenPlanner }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { financialPlannerAPI.getBeforePayday().then(setData).catch(() => setData(null)); }, [refreshKey]);
  if (!data || !data.end_of_month || !data.items.length) return null;

  const total = Number(data.total);
  const available = data.bank_available !== undefined && data.bank_available !== null ? Number(data.bank_available) : null;
  const short_by = available !== null ? total - available : null;

  return (
    <div className="card" style={{ marginBottom: 16, borderLeft: `4px solid ${short_by > 0 ? "#e11d48" : "#059669"}` }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
        Before your next paycheque ({short(data.payday)})
      </div>
      <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{fmt(total)} to pay</div>
      {available !== null && (
        <div style={{ fontSize: 13, marginTop: 2, color: short_by > 0 ? "#e11d48" : "var(--muted2)", fontWeight: short_by > 0 ? 700 : 400 }}>
          {fmt(available)} available in the bank
          {short_by > 0 ? `: ${fmt(short_by)} short` : `: ${fmt(-short_by)} left after`}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <button className="btn-secondary" style={{ padding: "6px 12px", fontSize: 13 }} onClick={() => setOpen(o => !o)}>
          {open ? "Hide payments" : `View payments (${data.items.length})`}
        </button>
        {onOpenPlanner && <button className="btn-ghost" style={{ padding: "6px 12px", fontSize: 13 }} onClick={onOpenPlanner}>Open Planner</button>}
      </div>
      {open && (
        <div style={{ marginTop: 10 }}>
          {data.items.map((i, n) => (
            <div key={n} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 0", borderTop: "1px solid var(--subtle2)" }}>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{i.label}</span>
                <span style={{ display: "block", fontSize: 12, color: "var(--muted2)" }}>
                  {i.category === "debt_min" || i.category === "debt_extra"
                    ? `Due ${short(i.due)} · better to pay by ${short(i.pay_by)}` : `Due ${short(i.due)}`}
                  {i.this_month ? " · still unpaid this month" : ""}
                </span>
              </span>
              <span style={{ fontSize: 15, fontWeight: 800, whiteSpace: "nowrap" }}>{fmt(Number(i.amount))}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
