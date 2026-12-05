import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";

// Planner → Savings: what goes into savings every month (emergency fund, RDs,
// chits, insurance premiums) and the insurance policies as long-term goals.
// Amounts come in each one's own currency (an RD stays in rupees); totals are
// shown in the app's currency.

const KIND = { emergency: "Emergency fund", insurance: "Insurance", rd: "Recurring deposit", chit: "Chit", fd: "Fixed deposit" };
const SYMBOL = { CAD: "$", INR: "₹", USD: "US$" };
const native = (v, cur) => `${SYMBOL[cur] || `${cur} `}${Math.round(parseFloat(v) || 0).toLocaleString("en-US")}`;
const monthYear = iso => iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "";
const eyebrow = { fontSize: 12, fontWeight: 600, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.6px", margin: "0 2px 8px" };

export default function SavingsOverview({ fmt, getRate = c => (c === "CAD" ? 1 : null) }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    financialPlannerAPI.getSavingsOverview().then(setData).catch(() => setErr("Couldn't load your savings."));
  }, []);

  if (err) return <div className="card" style={{ marginTop: 20, fontSize: 13, color: "#dc2626" }}>{err}</div>;
  if (!data) return null;
  if (!data.contributions.length && !data.long_term.length) return null;

  // getRate gives units of a currency per 1 CAD.
  const toCad = (v, cur) => {
    const r = cur === "CAD" ? 1 : getRate(cur);
    return r ? (parseFloat(v) || 0) / r : null;
  };
  const shown = (v, cur) => {
    const cad = toCad(v, cur);
    if (cur === "CAD") return fmt(v);
    return cad === null ? native(v, cur) : `${fmt(cad)} · ${native(v, cur)}`;
  };
  const total = data.contributions.reduce((s, c) => s + (toCad(c.per_month, c.currency) || 0), 0);
  const missing = data.contributions.some(c => toCad(c.per_month, c.currency) === null);

  return (
    <div style={{ marginTop: 20 }}>
      {data.contributions.length > 0 && <>
        <div style={eyebrow}>Monthly savings</div>
        <div className="card" style={{ marginBottom: 12 }}>
          {data.contributions.map(c => (
            <div key={`${c.kind}-${c.name}`} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "9px 0", borderBottom: "1px solid var(--subtle2)" }}>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{c.name}</span>
                <span style={{ display: "block", fontSize: 12, color: "var(--muted2)" }}>
                  {[KIND[c.kind], c.provider,
                    c.frequency !== "monthly" ? `${native(c.payment, c.currency)} ${c.frequency.replace("_", "-")}` : null,
                    c.ends ? `until ${monthYear(c.ends)}` : null].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: "nowrap", textAlign: "right" }}>{shown(c.per_month, c.currency)}<span style={{ fontWeight: 500, color: "var(--muted2)" }}>/mo</span></span>
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, paddingTop: 10, fontSize: 15, fontWeight: 800 }}>
            <span>Total a month</span>
            <span style={{ whiteSpace: "nowrap" }}>{fmt(total)}{missing ? " + more" : ""}</span>
          </div>
        </div>
      </>}

      {data.long_term.length > 0 && <>
        <div style={eyebrow}>Long-term goals</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12, marginBottom: 12 }}>
          {data.long_term.map(g => {
            const end = g.quoted_maturity || g.projected_maturity;
            return (
              <div key={g.id} className="card">
                <div style={{ fontSize: 15, fontWeight: 700 }}>{g.name}</div>
                <div style={{ fontSize: 12, color: "var(--muted2)", marginBottom: 10 }}>
                  {[g.provider, g.maturity_date ? `matures ${monthYear(g.maturity_date)}` : null].filter(Boolean).join(" · ")}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13 }}>
                  <span style={{ color: "var(--muted2)" }}>Worth now{g.value_basis === "estimate" ? " (estimate)" : ""}</span>
                  <b>{shown(g.value_now, g.currency)}</b>
                </div>
                {g.surrender_value !== g.value_now && (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, marginTop: 4 }}>
                    <span style={{ color: "var(--muted2)" }}>If cancelled now</span><span>{shown(g.surrender_value, g.currency)}</span>
                  </div>
                )}
                {end && (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, marginTop: 4 }}>
                    <span style={{ color: "var(--muted2)" }}>{g.quoted_maturity ? "At maturity (quoted)" : "At maturity (expected)"}</span>
                    <b>{shown(end, g.currency)}</b>
                  </div>
                )}
                <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 10 }}>
                  Premiums paid {shown(g.paid_so_far, g.currency)}{g.total_premiums ? ` of ${shown(g.total_premiums, g.currency)}` : ""}
                  {g.premiums_end ? ` · last premium ${monthYear(g.premiums_end)}` : ""}
                </div>
                {g.paid_progress !== null && (
                  <div style={{ height: 6, borderRadius: 4, background: "var(--subtle2)", marginTop: 6 }}
                    role="progressbar" aria-valuenow={Math.round(g.paid_progress)} aria-valuemin={0} aria-valuemax={100}
                    aria-label={`${g.name}: ${Math.round(g.paid_progress)}% of premiums paid`}>
                    <div style={{ width: `${Math.max(2, g.paid_progress)}%`, height: "100%", borderRadius: 4, background: "var(--accent)" }} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div style={{ fontSize: 11, color: "var(--muted2)", margin: "-4px 2px 0" }}>
          From the Investments page. Change a policy, RD or chit there.
        </div>
      </>}
    </div>
  );
}
