import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";

// Planner → Savings: what goes into savings every month (emergency fund, RDs
// and chits in full; for insurance only the part of the premium that goes into
// the fund), the share of income that is, the RDs and chits in detail, and the
// insurance policies as long-term goals.
// Amounts come in each one's own currency (an RD stays in rupees); totals are
// shown in the app's currency.

const KIND = { emergency: "Emergency fund", insurance: "Insurance", rd: "Recurring deposit", chit: "Chit", fd: "Fixed deposit", portfolio: "Investment account" };
const SYMBOL = { CAD: "$", INR: "₹", USD: "US$" };
// Rupees the Indian way (₹10,00,000), everything else 1,000,000.
const native = (v, cur) => `${SYMBOL[cur] || `${cur} `}${Math.round(parseFloat(v) || 0).toLocaleString(cur === "INR" ? "en-IN" : "en-US")}`;
const lakh = v => { const n = parseFloat(v) || 0; return n >= 100000 ? ` (${+(n / 100000).toFixed(2)} lakh)` : ""; };
const monthYear = iso => iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "";
const eyebrow = { fontSize: 12, fontWeight: 600, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.6px", margin: "0 2px 8px" };

export default function SavingsOverview({ fmt, getRate = c => (c === "CAD" ? 1 : null) }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [keepSaving, setKeepSaving] = useState(false);       // "What you own": keep saving the same each month

  useEffect(() => {
    financialPlannerAPI.getSavingsOverview().then(setData).catch(() => setErr("Couldn't load your savings."));
  }, []);

  if (err) return <div className="card" style={{ marginTop: 20, fontSize: 13, color: "#dc2626" }}>{err}</div>;
  if (!data) return null;
  if (!data.contributions.length && !data.long_term.length && !(data.savings || []).length && !(data.worth?.items || []).length) return null;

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

  // What it's all worth, debts left out: now and in 1, 5, 10, 20 years.
  const worth = data.worth && data.worth.items.length ? (() => {
    const w = data.worth;
    const keys = w.years.map(String);
    const sum = pick => w.items.reduce((t, it) => t + (toCad(pick(it), it.currency) || 0), 0);
    // As planned, or with the same saved each month after an RD or chit ends.
    const atOf = (it, k) => (keepSaving && it.at_saving ? it.at_saving[k] : it.at[k]);
    const canKeepSaving = w.items.some(it => it.at_saving);
    const totals = { now: sum(it => it.now), ...Object.fromEntries(keys.map(k => [k, sum(it => atOf(it, k) ?? it.now)])) };
    const unconverted = w.items.some(it => toCad(it.now, it.currency) === null);
    const yearOf = k => new Date(`${w.dates[k]}T12:00:00`).getFullYear();
    const max = Math.max(totals.now, ...keys.map(k => totals[k]), 1);
    const cell = { padding: "7px 6px", textAlign: "right", whiteSpace: "nowrap" };
    // Overall return: each item's return weighted by what it's worth now.
    const earning = w.items.filter(it => it.return_pct !== null && it.return_pct !== undefined && (toCad(it.now, it.currency) || 0) > 0);
    const weight = earning.reduce((t, it) => t + toCad(it.now, it.currency), 0);
    const overall = weight > 0 ? earning.reduce((t, it) => t + parseFloat(it.return_pct) * toCad(it.now, it.currency), 0) / weight : null;
    const pctText = v => `${v >= 0 ? "+" : ""}${(Math.round(v * 10) / 10).toFixed(1)}%`;
    const pctColor = v => (v > 0 ? "#059669" : v < 0 ? "#dc2626" : "var(--muted2)");
    return (
      <>
        <div style={eyebrow}>What you own</div>
        <div className="card" style={{ marginBottom: 12, background: "linear-gradient(135deg, rgba(5,150,105,0.10), rgba(0,112,243,0.08))" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
            <div style={{ fontSize: 12, color: "var(--muted2)" }}>Savings and investments, worth now</div>
            {overall !== null && (
              <div style={{ fontSize: 12, color: "var(--muted2)" }} title="Each item's return a year, weighted by what it's worth now.">
                Overall return <b style={{ fontSize: 15, color: pctColor(overall) }}>{pctText(overall)}</b> a year
              </div>
            )}
          </div>
          <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.5px", color: "#059669", lineHeight: 1.15 }}>
            {fmt(totals.now)}{unconverted ? " +" : ""}
          </div>
          {canKeepSaving && (
            <div role="group" aria-label="Projection" style={{ display: "inline-flex", marginTop: 12, padding: 3, borderRadius: 100,
                                                             border: "1px solid var(--border)", background: "var(--card)" }}>
              {[[false, "As planned"], [true, "Keep saving the same each month"]].map(([on, label]) => (
                <button key={label} type="button" aria-pressed={keepSaving === on} onClick={() => setKeepSaving(on)}
                  style={{ padding: "5px 12px", borderRadius: 100, border: "none", cursor: "pointer", fontFamily: "inherit",
                           fontSize: 12, fontWeight: 600, background: keepSaving === on ? "#059669" : "transparent",
                           color: keepSaving === on ? "#fff" : "var(--muted2)" }}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {/* Growth ahead: one bar per point in time */}
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${keys.length + 1}, 1fr)`, gap: 8, alignItems: "end", marginTop: 14, height: 120 }}
            role="img" aria-label={`Worth now ${fmt(totals.now)}; ${keys.map(k => `in ${k} year${k === "1" ? "" : "s"} ${fmt(totals[k])}`).join("; ")}`}>
            {[["now", "Now"], ...keys.map(k => [k, `${k} yr${k === "1" ? "" : "s"}`])].map(([k, label]) => (
              <div key={k} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", minWidth: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text)", marginBottom: 4, whiteSpace: "nowrap" }}>
                  {totals[k] >= 1e6 ? `${(totals[k] / 1e6).toFixed(2)}M` : totals[k] >= 1e4 ? `${Math.round(totals[k] / 1000)}k` : Math.round(totals[k]).toLocaleString()}
                </div>
                <div style={{ width: "100%", maxWidth: 46, height: `${Math.max(4, (totals[k] / max) * 80)}px`, borderRadius: "6px 6px 2px 2px",
                              background: k === "now" ? "#059669" : "#0070f3", opacity: k === "now" ? 1 : 0.55 + 0.45 * (keys.indexOf(k) + 1) / keys.length }} />
                <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 4 }}>{label}</div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 13, marginTop: 12 }}>
            {keys.filter(k => totals[k] > totals.now).slice(0, 1).map(k => (
              <span key={k}>In {k} year{k === "1" ? "" : "s"} ({yearOf(k)}): <b style={{ color: "#059669" }}>+{fmt(totals[k] - totals.now)}</b> more. </span>
            ))}
            {totals[keys[keys.length - 1]] > totals.now && (
              <span>By {yearOf(keys[keys.length - 1])}: <b>{fmt(totals[keys[keys.length - 1]])}</b>.</span>
            )}
          </div>

          <div style={{ overflowX: "auto", marginTop: 12 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr style={{ color: "var(--muted2)", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.4px" }}>
                  <th style={{ ...cell, textAlign: "left" }}></th><th style={cell}>Return a year</th><th style={cell}>Now</th>
                  {keys.map(k => <th key={k} style={cell}>{yearOf(k)}</th>)}
                </tr>
              </thead>
              <tbody>
                {w.items.map(it => (
                  <tr key={`${it.kind}-${it.name}`} style={{ borderTop: "1px solid var(--subtle2)" }}>
                    <td style={{ ...cell, textAlign: "left", whiteSpace: "normal", minWidth: 120 }}>
                      <div style={{ fontWeight: 600 }}>{it.name}</div>
                      {it.note && <div style={{ fontSize: 11, color: "var(--muted2)" }}>{it.note}</div>}
                    </td>
                    <td style={cell} title={it.return_basis || undefined}>
                      {it.return_pct !== null && it.return_pct !== undefined
                        ? <b style={{ color: pctColor(parseFloat(it.return_pct)) }}>{pctText(parseFloat(it.return_pct))}</b>
                        : <span style={{ color: "var(--muted2)" }}>—</span>}
                      {it.return_basis && <div style={{ fontSize: 10, color: "var(--muted2)", whiteSpace: "normal", maxWidth: 130, marginLeft: "auto" }}>{it.return_basis}</div>}
                    </td>
                    <td style={{ ...cell, fontWeight: 600 }}>{shown(it.now, it.currency)}</td>
                    {keys.map(k => <td key={k} style={cell}>{atOf(it, k) === null ? "—" : shown(atOf(it, k), it.currency)}</td>)}
                  </tr>
                ))}
                <tr style={{ borderTop: "1px solid var(--border)", fontWeight: 800 }}>
                  <td style={{ ...cell, textAlign: "left" }}>Total</td>
                  <td style={{ ...cell, color: overall !== null ? pctColor(overall) : undefined }}>{overall !== null ? pctText(overall) : ""}</td>
                  <td style={{ ...cell, color: "#059669" }}>{fmt(totals.now)}</td>
                  {keys.map(k => <td key={k} style={cell}>{fmt(totals[k])}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 8 }}>
            Bank balances and debts aren't counted. Ahead is an estimate: deposits and chits as planned; when a chit ends its KSFE deposit renews itself, and a deposit that matures is put back at the same rate (see each row); policies at their expected return
            (what cancelling would pay).{" "}
            {keepSaving ? "Keep saving: after an RD or chit ends, the same amount goes in each month (a new RD, a new chit), earning the same."
              : "As planned: the payments you've already committed to, then nothing new."}{unconverted ? " Some amounts have no exchange rate yet, so they're left out of the totals." : ""}
          </div>
        </div>
      </>
    );
  })() : null;

  return (
    <div style={{ marginTop: 20 }}>
      {worth}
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
              {v.kind === "rd" || v.kind === "portfolio" ? <>
                {row(`Paid in (${v.payments_made} deposits)`, shown(v.paid_so_far, v.currency))}
                {row(v.kind === "portfolio" ? "Growth so far" : "Interest so far", shown(v.interest_so_far, v.currency))}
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
