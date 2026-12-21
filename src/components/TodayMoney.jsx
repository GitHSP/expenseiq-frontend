import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";
import Icon from "./Icon";

// Home, at the top: money right now. Safe to spend until the next paycheque, a red
// warning when the bank is going below zero, and cards at 90% or more.
// Same figures as the Planner's Cash flow, so they match what Aurora says.

const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function TodayMoney({ fmt, refreshKey, onOpenPlanner }) {
  const [data, setData] = useState(null);
  useEffect(() => { financialPlannerAPI.getTodayMoney().then(setData).catch(() => setData(null)); }, [refreshKey]);
  if (!data) return null;

  const safe = data.safe_to_spend !== null ? Number(data.safe_to_spend) : null;
  const short = data.below_zero;
  const full = (data.cards || []).filter(c => c.nearly_full);
  const label = { fontSize: 11, fontWeight: 600, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px" };

  return (
    <div style={{ marginBottom: 20 }}>
      {short && (
        <button onClick={onOpenPlanner} style={{
          width: "100%", display: "flex", gap: 10, alignItems: "flex-start", textAlign: "left", fontFamily: "inherit",
          padding: "12px 14px", marginBottom: 10, borderRadius: 12, cursor: onOpenPlanner ? "pointer" : "default",
          background: "var(--neg-bg)", border: "1px solid var(--neg-border)", color: "var(--text)" }}>
          <Icon name="warning" size={18} color="var(--neg-text)" style={{ flexShrink: 0, marginTop: 1 }} />
          <span style={{ fontSize: 14, lineHeight: 1.4 }}>
            <strong style={{ color: "var(--neg-text)" }}>Your bank goes below zero on {day(short.date)}</strong>
            {" "}(about {fmt(Number(short.balance))}) when {short.label} comes out.
          </span>
        </button>
      )}

      <div className="card" style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center", marginBottom: 0 }}>
        <div style={{ flex: "1 1 140px", minWidth: 0 }}>
          <div style={label}>Safe to spend</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 2, color: safe === 0 ? "var(--neg-text)" : "var(--text)" }}>
            {safe === null ? "—" : fmt(safe)}
          </div>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>
            {data.next_payday ? `until your paycheque on ${day(data.next_payday)}` : "after the bills ahead"}
          </div>
        </div>
        {full.length > 0 && (
          <div style={{ flex: "1 1 160px", minWidth: 0 }}>
            <div style={label}>Cards nearly full</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
              {full.map(c => (
                <span key={c.name} style={{ fontSize: 12, fontWeight: 600, padding: "4px 10px", borderRadius: 20,
                                            background: "var(--warn-bg)", color: "var(--warn-text)", border: "1px solid var(--warn-border)" }}>
                  {c.name} {c.usage}%
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
