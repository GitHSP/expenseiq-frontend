import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";

// Planner → Savings: what goes into savings every month (emergency fund, RDs
// and chits in full; for insurance only the part of the premium that goes into
// the fund), the share of income that is, the RDs and chits in detail, and the
// insurance policies as long-term goals.
// Amounts come in each one's own currency (an RD stays in rupees); totals are
// shown in the app's currency.

const KIND = { emergency: "Emergency fund", insurance: "Insurance", rd: "Recurring deposit", chit: "Chit", fd: "Fixed deposit" };
const SYMBOL = { CAD: "$", INR: "₹", USD: "US$" };
// Rupees the Indian way (₹10,00,000), everything else 1,000,000.
const native = (v, cur) => `${SYMBOL[cur] || `${cur} `}${Math.round(parseFloat(v) || 0).toLocaleString(cur === "INR" ? "en-IN" : "en-US")}`;
const lakh = v => { const n = parseFloat(v) || 0; return n >= 100000 ? ` (${+(n / 100000).toFixed(2)} lakh)` : ""; };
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
  if (!data.contributions.length && !data.long_term.length && !(data.savings || []).length) return null;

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
  const income = parseFloat(data.income_per_month) || 0;
  const share = income > 0 ? (total / income) * 100 : null;
  const row = (label, value, strong) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, marginTop: 4 }}>
      <span style={{ color: "var(--muted2)" }}>{label}</span>{strong ? <b>{value}</b> : <span>{value}</span>}
    </div>
  );

  const has = x => x !== null && x !== undefined;
  const pct = x => `${parseFloat(x) >= 0 ? "+" : ""}${parseFloat(x)}%`;
  const signed = (x, cur) => <span style={{ color: parseFloat(x) >= 0 ? "#059669" : "#dc2626", fontWeight: 600 }}>
    {parseFloat(x) >= 0 ? "+" : "−"}{shown(Math.abs(parseFloat(x)), cur)}</span>;
  const section = t => <div style={{ ...eyebrow, fontSize: 11, margin: "12px 0 2px" }}>{t}</div>;

  // A chit, in the order it happens: what you pay, what the share saves you,
  // the prize, then how the result adds up.
  const chitDetails = v => {
    const cur = v.currency;
    const setInst = parseFloat(v.set_instalment) || 0;
    const parts = [
      has(v.share_at_end) && ["Share (dividend) over the whole chit", v.share_at_end],
      v.prized && has(v.deposit_interest_at_end) && ["Interest on the prize", v.deposit_interest_at_end],
      v.prized && parseFloat(v.bid_discount) > 0 && ["Discount given up to take the prize", -parseFloat(v.bid_discount)],
    ].filter(Boolean);
    const rest = parseFloat(v.profit_at_end) - parts.reduce((t, [, x]) => t + parseFloat(x), 0);
    if (Math.abs(rest) >= 1) parts.push([v.prized ? "Other (chit value vs. instalments)" : "Chit value received vs. set instalments", rest]);
    return <>
      {section("Payments")}
      {setInst > 0 && row("Set instalment", `${shown(setInst, cur)}/mo`)}
      {row(`Paid until now (${v.payments_made} instalments)`, shown(v.paid_so_far, cur), true)}
      {parseFloat(v.share_so_far) > 0 && row(`Instead of ${native(v.set_so_far, cur)} at the set instalment`,
        <span>{signed(v.share_so_far, cur)} saved by the share{has(v.share_pct_so_far) ? ` (${parseFloat(v.share_pct_so_far)}% less)` : ""}</span>)}
      {v.payments_left > 0 && row(`Still to pay (${v.payments_left} left, ${native(v.per_month, cur)}${v.last_instalment && parseFloat(v.last_instalment) > parseFloat(v.per_month) + 1 ? ` rising to ~${native(v.last_instalment, cur)}` : " each"})`, shown(v.still_to_pay, cur))}
      {v.months_behind > 0 && row("Not logged yet", `${v.months_behind} month${v.months_behind === 1 ? "" : "s"}`)}
      {v.end_date && row("Ends", monthYear(v.end_date))}

      {v.prized && <>
        {section("Prize")}
        {row(`Received${v.prized_date ? ` (${monthYear(v.prized_date)})` : ""}`, v.prize_amount ? shown(v.prize_amount, cur) : "Yes")}
        {v.deposit_value_now && row(`Deposit now${v.deposit_where ? ` (${v.deposit_where}${v.deposit_rate ? `, ${parseFloat(v.deposit_rate)}%` : ""})` : ""}`, shown(v.deposit_value_now, cur))}
        {has(v.deposit_interest_so_far) && row("Interest on it so far", signed(v.deposit_interest_so_far, cur))}
      </>}

      {section("Profit until now")}
      {row(v.prized ? "Share + interest so far" : "Share so far",
        <span>{signed(v.profit_so_far, cur)}{has(v.profit_so_far_pct) ? ` (${pct(v.profit_so_far_pct)} of what you've paid)` : ""}</span>)}

      {section("At the end")}
      {parts.map(([label, x]) => <div key={label}>{row(label, signed(x, cur))}</div>)}
      <div style={{ borderTop: "1px solid var(--subtle2)", marginTop: 6, paddingTop: 2 }}>
        {row(parseFloat(v.profit_at_end) >= 0 ? "Profit at the end" : "Loss at the end",
          <b>{signed(v.profit_at_end, cur)}{has(v.profit_pct) ? ` (${pct(v.profit_pct)})` : ""}</b>)}
        {has(v.yearly_return) && row("Expected return", <b style={{ color: parseFloat(v.yearly_return) >= 0 ? "#059669" : "#dc2626" }}>{parseFloat(v.yearly_return)}% a year</b>)}
      </div>
      <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 6 }}>
        Profit % is of everything you pay in over the whole chit. The yearly return also counts when each payment went in and when the money comes back.
      </div>
    </>;
  };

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
                  {c.kind === "insurance" && (c.cost_per_month
                    ? <span style={{ display: "block" }}>Into the fund, of the {shown(c.premium_per_month, c.currency)} premium: the cover, fees and tax take {shown(c.cost_per_month, c.currency)}</span>
                    : <span style={{ display: "block" }}>The whole premium: add the policy plan or yearly cost on Investments to count only what's invested</span>)}
                </span>
              </span>
              <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: "nowrap", textAlign: "right" }}>{shown(c.per_month, c.currency)}<span style={{ fontWeight: 500, color: "var(--muted2)" }}>/mo</span></span>
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, paddingTop: 10, fontSize: 15, fontWeight: 800 }}>
            <span>Total a month</span>
            <span style={{ whiteSpace: "nowrap" }}>{fmt(total)}{missing ? " + more" : ""}</span>
          </div>
          {share !== null && (
            <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 4 }}>
              <b style={{ color: "var(--text)" }}>{share.toFixed(1)}%</b> of your income ({fmt(income)} a month expected in the Planner)
            </div>
          )}
        </div>
      </>}

      {(data.savings || []).length > 0 && <>
        <div style={eyebrow}>Savings</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12, marginBottom: 12 }}>
          {data.savings.map(v => (
            <div key={v.id} className="card">
              <div style={{ fontSize: 15, fontWeight: 700 }}>{v.name}</div>
              <div style={{ fontSize: 12, color: "var(--muted2)", marginBottom: 8 }}>
                {[KIND[v.kind], v.provider, v.kind === "rd" && v.maturity_date ? `matures ${monthYear(v.maturity_date)}` : null,
                  v.kind === "chit" && v.chit_value ? `${native(v.chit_value, v.currency)}${v.currency === "INR" ? lakh(v.chit_value) : ""} chit` : null].filter(Boolean).join(" · ")}
              </div>
              {v.kind === "rd" ? <>
                {row(`Paid in (${v.payments_made} deposits)`, shown(v.paid_so_far, v.currency))}
                {row("Interest so far", shown(v.interest_so_far, v.currency))}
                {row("Worth now", shown(v.value_now, v.currency), true)}
                {v.maturity && row(`At maturity${v.rate ? ` (${parseFloat(v.rate)}%)` : ""}`, shown(v.maturity, v.currency), true)}
                {v.interest_at_maturity && row("Interest by then", `${shown(v.interest_at_maturity, v.currency)}${v.interest_pct ? ` (+${parseFloat(v.interest_pct)}%)` : ""}`)}
              </> : <>
                {chitDetails(v)}
              </>}
            </div>
          ))}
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
