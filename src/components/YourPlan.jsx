import { useEffect, useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Icon from "./Icon";
import UsagePlan from "./UsagePlan";
import { financialPlannerAPI } from "../utils/api";

// Analytics → Your plan. The answer comes first: when you're done, what to pay
// each month and where the extra goes. Everything else opens on demand.
// The server does the sums, in CAD; this shows them in the app's currency.
const YEARS = [1, 2, 3, 4, 5, 7, 10, 15];
const SCENARIOS = { planner: "Your Planner", pay: "Actual spending", pace: "Your amount", goal: "Your goal", minimums: "Minimums only" };
const num = v => parseFloat(v) || 0;

function load(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function save(key, value) {
  try {
    if (value === null || value === "") localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
}

const monthYear = iso => iso
  ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" })
  : "—";

function duration(months) {
  if (months === null || months === undefined) return "";
  if (months === 0) return "Now";
  const y = Math.floor(months / 12), m = months % 12;
  return [y ? `${y} yr${y === 1 ? "" : "s"}` : "", m ? `${m} mo${m === 1 ? "" : "s"}` : ""].filter(Boolean).join(" ");
}

const fieldStyle = {
  width: "100%", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, padding: "10px 11px",
  fontSize: 14, color: "var(--text)", fontFamily: "inherit", boxSizing: "border-box",
};
const labelStyle = { display: "block", fontSize: 11, fontWeight: 600, color: "var(--muted2)", marginBottom: 5 };
const eyebrow = { fontSize: 11, fontWeight: 600, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px" };
const sectionGap = { marginBottom: 12 };
const tapStyle = { touchAction: "manipulation", WebkitTapHighlightColor: "transparent", cursor: "pointer", fontFamily: "inherit" };
const EXTRA = "#059669";

// "What do you want to see?" and the parts of the page each choice shows.
const FOCUSES = { all: "Everything", free: "Debt-free", usage: "Card usage", amount: "Pay down an amount" };
const FOCUS_PARTS = { free: ["money", "answer", "debts"], usage: ["money"], amount: ["money", "debts"] };
// Picking one of these also sets how the Planner pays the cards (saved to the account).
const STRATEGY_OF = { free: "avalanche", usage: "usage" };
const addMonthsIso = n => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };

export default function YourPlan({ formatAmount, getRate = c => (c === "CAD" ? 1 : null), currency = "CAD" }) {
  const money = v => formatAmount ? formatAmount(num(v)) : `$${num(v).toFixed(2)}`;
  // Whole amounts: these are estimates, and cents would suggest otherwise.
  const fmt = v => money(Math.round(num(v))).replace(/\.00$/, "");
  const rate = currency === "CAD" ? 1 : (getRate(currency) || 1);

  // Saved in CAD, so they follow the app's currency.
  const [years, setYears] = useState(() => parseInt(load("glacier_plan_years"), 10) || 3);
  const [budgetCad, setBudgetCad] = useState(() => load("glacier_plan_budget"));
  const [hourlyCad, setHourlyCad] = useState(() => load("glacier_plan_hourly"));
  const [budgetText, setBudgetText] = useState("");
  const [hourlyText, setHourlyText] = useState("");
  const [chosen, setChosen] = useState(null);       // the scenario shown
  const [debtIds, setDebtIds] = useState(() => load("glacier_plan_debts") || "");   // "" = all
  // What to show: everything, or just one answer (remembered on this device).
  const [focus, setFocus] = useState(() => load("glacier_plan_focus") || "all");
  // How the Planner pays the cards (on the account, not this device).
  const [strategy, setStrategy] = useState(null);
  const [strategyErr, setStrategyErr] = useState("");
  useEffect(() => { financialPlannerAPI.getUsagePlan().then(d => setStrategy(d.strategy || "avalanche")).catch(() => {}); }, []);
  async function chooseStrategy(mode) {
    if (mode === strategy) return;
    setStrategyErr("");
    try { const d = await financialPlannerAPI.saveCardPlan({ strategy: mode }); setStrategy(d.strategy); }
    catch (e) { setStrategyErr(e.message || "Couldn't change it."); }
  }
  const [usageTarget, setUsageTarget] = useState(() => parseInt(load("glacier_plan_usage"), 10) || 30);
  const [payDownCad, setPayDownCad] = useState(() => load("glacier_plan_paydown") || "");
  const [payDownText, setPayDownText] = useState("");
  // What if: typed in the app's currency; extra hours use the take-home hourly rate.
  const [whatif, setWhatif] = useState({ hours: "", cut: "", lump: "" });
  const [plan, setPlan] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [worth, setWorth] = useState(null);
  const [error, setError] = useState("");

  const whatifExtraCad = Math.max(num(whatif.hours) * num(hourlyCad) * 52 / 12 + num(whatif.cut) / rate, 0);
  const whatifLumpCad = Math.max(num(whatif.lump) / rate, 0);
  const typed = cad => (cad === null || cad === "" ? "" : String(Math.round(num(cad) * rate * 100) / 100));
  useEffect(() => {
    setBudgetText(typed(budgetCad));
    setHourlyText(typed(hourlyCad));
    setPayDownText(typed(payDownCad));
    // Only when the currency changes: typing mustn't rewrite the box.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rate]);

  function changeMoney(text, setText, setCad, key) {
    setText(text);
    const value = parseFloat(text);
    const cad = text.trim() !== "" && value >= 0 ? String(value / rate) : null;
    setCad(cad);
    save(key, cad);
  }

  useEffect(() => {
    let live = true;
    setUpdating(true);
    const timer = setTimeout(() => {
      financialPlannerAPI.getOutlook({ targetMonths: years * 12, budget: budgetCad, debts: debtIds,
                                       whatifExtra: whatifExtraCad, whatifLump: whatifLumpCad,
                                       usage: focus === "usage" ? usageTarget : undefined })
        .then(p => { if (live) { setPlan(p); setError(""); setUpdating(false); } })
        .catch(() => { if (live) { setError("Couldn't load your plan. Try again in a moment."); setUpdating(false); } });
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [years, budgetCad, debtIds, whatifExtraCad, whatifLumpCad, focus, usageTarget]);

  useEffect(() => {
    let live = true;
    financialPlannerAPI.getNetWorth().then(w => { if (live) setWorth(w); }).catch(() => {});
    return () => { live = false; };
  }, []);

  if (error && !plan) return <div className="card" style={{ color: "#dc2626", fontSize: 13 }}>{error}</div>;
  if (!plan) return <div className="card" style={{ color: "var(--muted2)", fontSize: 13 }}>Working out your plan...</div>;

  // The ticks follow what's tapped right away; the numbers catch up from the server.
  const allIds = plan.all_debts.map(d => d.id);
  const selected = debtIds ? debtIds.split(",").map(Number).filter(id => allIds.includes(id)) : allIds;
  function chooseDebts(ids) {
    if (ids.length === 0) return;                   // always at least one
    const value = ids.length === allIds.length ? "" : ids.join(",");
    setDebtIds(value);
    save("glacier_plan_debts", value);
  }

  const basis = plan.basis;
  const tabs = Object.keys(SCENARIOS).filter(id => id !== "pace" || basis.entered);
  const view = tabs.includes(chosen) ? chosen : (basis.entered ? "pace" : "planner");
  const s = plan.scenarios[view];
  const goal = plan.scenarios.goal;
  const source = basis.source === "statements"
    ? `your average over ${basis.months.length} month${basis.months.length === 1 ? "" : "s"} of statements`
    : "the income and payments in your Planner";
  const rows = plan.debts.map(d => ({ ...d, ...s.debts[d.id] }));
  const totalMinimum = rows.reduce((t, d) => t + d.minimum, 0);
  const totalExtra = rows.reduce((t, d) => t + d.extra, 0);
  const totalPayment = rows.reduce((t, d) => t + d.payment, 0);
  const extraTo = rows.filter(d => d.extra >= 1).sort((a, b) => b.extra - a.extra);
  const withLimits = plan.debts.filter(d => d.limit);
  const noLimit = plan.debts.filter(d => d.is_card && !d.limit).length;
  const used = withLimits.reduce((t, d) => t + d.balance, 0);
  const limits = withLimits.reduce((t, d) => t + d.limit, 0);
  const overall = limits ? used / limits * 100 : null;
  // "Pay down $X": the first month the chosen debts are that much lower.
  const chosenTotal = rows.reduce((t, d) => t + num(d.balance), 0);
  const payDownGoal = num(payDownCad);
  const payDownMonth = payDownGoal > 0 ? (s.balances || []).findIndex(b => chosenTotal - b >= payDownGoal) + 1 : 0;
  const show = part => focus === "all" || (FOCUS_PARTS[focus] || []).includes(part);

  return (
    <div style={{ marginBottom: 28 }}>
      {!plan.has_debts ? (
        <div className="card" style={{ ...sectionGap, fontSize: 14, fontWeight: 600, color: EXTRA }}>
          No active debts in your Planner. You're debt-free.
        </div>
      ) : (
        <>
          <DebtPicker debts={plan.all_debts} selected={selected} other={plan.other_payments} fmt={fmt} onChange={chooseDebts} />

          {/* What to show: just the answer you need */}
          <div className="card" style={sectionGap}>
            <div style={{ ...eyebrow, marginBottom: 8 }}>What do you want to see?</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {Object.entries(FOCUSES).map(([id, label]) => (
                <button key={id} onClick={() => { setFocus(id); save("glacier_plan_focus", id); if (STRATEGY_OF[id]) chooseStrategy(STRATEGY_OF[id]); }} aria-pressed={focus === id}
                  style={{ ...tapStyle, minHeight: 38, borderRadius: 20, padding: "0 14px", fontSize: 13, fontWeight: 600,
                           background: focus === id ? "var(--accent-bg)" : "transparent", color: focus === id ? "var(--accent-text)" : "var(--text)",
                           border: `1px solid ${focus === id ? "var(--accent)" : "var(--border)"}` }}>{label}</button>
              ))}
            </div>
            {strategy && (
              <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 8 }}>
                Planner pays the cards by <b style={{ color: "var(--text)" }}>{strategy === "usage" ? "the card usage plan" : "avalanche (highest interest first)"}</b>.
                {" "}Pick {strategy === "usage" ? "Debt-free" : "Card usage"} to switch.
                {strategyErr && <span style={{ color: "#dc2626" }}> {strategyErr}</span>}
              </div>
            )}
            {focus === "usage" && (
              <div style={{ marginTop: 12, maxWidth: 220 }}>
                <label style={labelStyle} htmlFor="plan-usage">Get card usage under (%)</label>
                <input id="plan-usage" type="number" min="1" max="99" inputMode="numeric" style={fieldStyle} value={usageTarget}
                  onChange={e => { const v = Math.min(Math.max(parseInt(e.target.value, 10) || 0, 0), 99); setUsageTarget(v || ""); if (v) save("glacier_plan_usage", String(v)); }} />
              </div>
            )}
            {focus === "amount" && (
              <div style={{ marginTop: 12, maxWidth: 260 }}>
                <label style={labelStyle} htmlFor="plan-paydown">Pay off this much ({currency})</label>
                <input id="plan-paydown" type="number" min="0" inputMode="decimal" style={fieldStyle} value={payDownText} placeholder="e.g. 5000"
                  onChange={e => changeMoney(e.target.value, setPayDownText, setPayDownCad, "glacier_plan_paydown")} />
              </div>
            )}
          </div>

          {focus === "usage" && <UsagePlan fmt={fmt} />}

          {focus === "usage" && s.utilization && (
            <div className="card" style={{ ...sectionGap, opacity: updating ? 0.6 : 1, transition: "opacity 0.15s" }}>
              {(() => {
                const hit = s.utilization.overall[String(usageTarget)];
                // Same total as the card list below (each card is rounded up on its own).
                const cardHits = withLimits.map(d => (s.utilization.cards[d.id] || {})[String(usageTarget)]);
                const cardsOff = cardHits.every(Boolean) ? cardHits.reduce((t, h) => t + h.amount, 0) : hit && hit.amount;
                return hit ? (
                  <>
                    <div style={eyebrow}>All cards under {usageTarget}% by</div>
                    <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.6px", marginTop: 2, color: hit.months === null ? "#dc2626" : "var(--text)" }}>
                      {hit.months === 0 ? "Already there" : hit.months ? monthYear(hit.date) : "Not reached"}
                    </div>
                    <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 2 }}>
                      {hit.months === 0 ? `You're at ${Math.round(overall)}% now.` : `You're using ${Math.round(overall)}% of your limits now. Paying ${fmt(cardsOff)} off the cards gets you there. Here's each card:`}
                    </div>
                  </>
                ) : <div style={{ fontSize: 13, color: "var(--muted2)" }}>Working it out...</div>;
              })()}
              <UsageBreakdown cards={rows.filter(d => d.limit)} hits={s.utilization.cards} target={usageTarget} fmt={fmt} />
              {noLimit > 0 && <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 8 }}>Cards without a limit in the Planner aren't included.</div>}
            </div>
          )}

          {focus === "amount" && (
            <div className="card" style={{ ...sectionGap, opacity: updating ? 0.6 : 1, transition: "opacity 0.15s" }}>
              {payDownGoal > 0 ? (
                <>
                  <div style={eyebrow}>{fmt(payDownGoal)} paid off by</div>
                  <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.6px", marginTop: 2, color: payDownMonth > 0 ? "var(--text)" : "#dc2626" }}>
                    {payDownGoal > chosenTotal ? "More than you owe" : payDownMonth > 0 ? monthYear(addMonthsIso(payDownMonth)) : "Not reached"}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 2 }}>
                    {payDownMonth > 0 ? `${duration(payDownMonth)}, paying ${fmt(totalPayment)} a month (${fmt(totalExtra)} above the minimums).`
                                      : `You owe ${fmt(chosenTotal)} on these debts.`}
                  </div>
                </>
              ) : <div style={{ fontSize: 13, color: "var(--muted2)" }}>Type how much you want to pay off.</div>}
            </div>
          )}

          {/* Which money the plan is based on */}
          {show("money") && <>
          <div style={{ ...sectionGap, display: "flex", gap: 6, overflowX: "auto", WebkitOverflowScrolling: "touch", paddingBottom: 2 }}>
            {tabs.map(id => (
              <button key={id} onClick={() => setChosen(id)} aria-pressed={view === id} style={{
                ...tapStyle, flex: "0 0 auto", minHeight: 40, background: view === id ? "var(--accent)" : "var(--card)", color: view === id ? "var(--accent-ink)" : "var(--text)",
                border: `1px solid ${view === id ? "var(--accent)" : "var(--border)"}`, borderRadius: 20, padding: "0 14px", fontSize: 13, fontWeight: 600,
              }}>{SCENARIOS[id]}</button>
            ))}
          </div>

          </>}

          {/* The answer */}
          {show("answer") && <div className="card" style={{ ...sectionGap, opacity: updating ? 0.6 : 1, transition: "opacity 0.15s" }}>
            <div style={eyebrow}>{plan.other_payments > 0 ? "Chosen debts done by" : "Debt-free by"}</div>
            <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.6px", color: s.months ? "var(--text)" : "#dc2626", marginTop: 2 }}>
              {s.months ? monthYear(s.date) : "Not reached"}
            </div>
            <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 2 }}>
              {s.months
                ? `${duration(s.months)}, with ${fmt(s.interest)} more in interest`
                : `There isn't enough left to clear ${fmt(plan.total_debt)} at this amount`}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 14 }}>
              <Tile label="Pay a month" value={fmt(totalPayment)} strong />
              <Tile label="Minimums" value={fmt(totalMinimum)} />
              <Tile label="Extra" value={fmt(totalExtra)} color={totalExtra >= 1 ? EXTRA : undefined} />
            </div>
            {extraTo.length > 0 && (
              <div style={{ fontSize: 14, color: "var(--text)", marginTop: 12, lineHeight: 1.5 }}>
                Put the extra on {extraTo.map((d, i) => (
                  <span key={d.id}>{i > 0 ? ", then " : ""}<strong>{d.name}</strong> (<strong style={{ color: EXTRA }}>{fmt(d.extra)}</strong>)</span>
                ))}.
              </div>
            )}
            {view === "pay" && basis.estimated_budget <= 0 && !basis.entered && (
              <div style={{ fontSize: 12, color: "var(--warn-text)", marginTop: 10, lineHeight: 1.5 }}>
                Spending ({fmt(basis.living)}) looks higher than pay ({fmt(basis.pay)}). Your own transfers may be counted as spending, so check Accounts → Rules.
              </div>
            )}
          </div>}

          {show("whatif") && <WhatIf plan={plan} whatif={whatif} setWhatif={setWhatif} hourlyCad={hourlyCad} currency={currency}
            fmt={fmt} updating={updating} />}

          {/* Each debt */}
          {show("debts") && <div className="card" style={{ ...sectionGap, opacity: updating ? 0.6 : 1, transition: "opacity 0.15s" }}>
            <div className="card-title" style={{ marginBottom: 2 }}>What to pay on each debt</div>
            <div style={{ fontSize: 12, color: "var(--muted2)", marginBottom: 6 }}>Next month. When one finishes, its payment moves to the next.</div>
            {rows.map(d => (
              <div key={d.id} style={{ padding: "10px 0", borderTop: "1px solid var(--subtle2)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text)", minWidth: 0, overflowWrap: "anywhere" }}>{d.name}</div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: "var(--text)", whiteSpace: "nowrap" }}>{fmt(d.payment)}</div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", fontSize: 12, color: "var(--muted2)", marginTop: 2 }}>
                  <span>{fmt(d.balance)} at {d.rate}%{d.months ? ` · done ${monthYear(d.date)}` : ""}</span>
                  <span style={{ whiteSpace: "nowrap" }}>
                    {fmt(d.minimum)} min{d.extra >= 1 && <strong style={{ color: EXTRA }}> + {fmt(d.extra)} extra</strong>}
                  </span>
                </div>
              </div>
            ))}
          </div>}

          {/* Card usage */}
          {show("usage_all") && s.utilization && (
            <div className="card" style={{ ...sectionGap, opacity: updating ? 0.6 : 1, transition: "opacity 0.15s" }}>
              <div className="card-title" style={{ marginBottom: 2 }}>Getting card usage down</div>
              <div style={{ fontSize: 12, color: "var(--muted2)", marginBottom: 6 }}>
                The amount to pay down and when you'd get there. Under 30% is the common credit score guideline.
                {noLimit > 0 && " Cards without a limit in the Planner aren't included."}
              </div>
              <UsageRow name="All cards" percent={overall} hits={s.utilization.overall} targets={plan.utilization_targets} fmt={fmt} strong />
              {withLimits.map(d => (
                <UsageRow key={d.id} name={d.name} percent={d.utilization} hits={s.utilization.cards[d.id]} targets={plan.utilization_targets} fmt={fmt} />
              ))}
            </div>
          )}

          {/* Everything else opens on demand */}
          {show("details") && <>
          <Details title="Change my goal or amount" sub={`Goal: ${years} year${years === 1 ? "" : "s"}${basis.entered ? `, paying ${fmt(basis.budget + num(plan.other_payments))} a month` : ""}`}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <div style={{ flex: "1 1 130px" }}>
                <label style={labelStyle} htmlFor="plan-years">Goal: debt-free in</label>
                <select id="plan-years" style={fieldStyle} value={years}
                  onChange={e => { const y = parseInt(e.target.value, 10); setYears(y); save("glacier_plan_years", String(y)); }}>
                  {YEARS.map(y => <option key={y} value={y}>{y} year{y === 1 ? "" : "s"}</option>)}
                </select>
              </div>
              <div style={{ flex: "1 1 170px" }}>
                <label style={labelStyle} htmlFor="plan-budget">Total I can pay on all debts ({currency}/month)</label>
                <input id="plan-budget" type="number" min="0" inputMode="decimal" style={fieldStyle} value={budgetText}
                  placeholder={`Minimums are ${Math.round(num(plan.debts_need) * rate)}`}
                  onChange={e => changeMoney(e.target.value, setBudgetText, setBudgetCad, "glacier_plan_budget")} />
              </div>
              <div style={{ flex: "1 1 130px" }}>
                <label style={labelStyle} htmlFor="plan-hourly">Take-home per hour ({currency})</label>
                <input id="plan-hourly" type="number" min="0" inputMode="decimal" style={fieldStyle} value={hourlyText} placeholder="Optional"
                  onChange={e => changeMoney(e.target.value, setHourlyText, setHourlyCad, "glacier_plan_hourly")} />
              </div>
            </div>
          </Details>

          <Details title="Where the money comes from" sub="Pay, bills and what's left over">
            <Projection title="With your Planner" s={plan.scenarios.planner} fmt={fmt} rows={[
              { label: "Pay", sign: 1, amount: basis.planner_pay, items: basis.breakdown.pay },
              { label: "Recurring bills", sign: -1, amount: basis.planner_bills, items: basis.breakdown.bills },
              ...(num(basis.planner_savings) > 0 ? [{ label: "Emergency fund", sign: -1, amount: basis.planner_savings }] : []),
              { label: "Debt minimums", sign: -1, amount: plan.debts_need, items: basis.breakdown.minimums },
            ]} />
            <div style={{ height: 18 }} />
            <Projection title="With your actual spending" s={plan.scenarios.pay} fmt={fmt} rows={[
              { label: "Pay", sign: 1, amount: basis.pay, items: basis.breakdown.pay },
              { label: "Everyday spending", sign: -1, amount: basis.living, items: basis.breakdown.spending },
              { label: "Debt minimums", sign: -1, amount: plan.debts_need, items: basis.breakdown.minimums },
            ]} />
          </Details>

          <Details title={`Income needed to finish by ${monthYear(goal.date)}`} sub={`${fmt(plan.goal.planner_income_needed)} a month with your Planner`}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 20 }}>
              <IncomeNeeded title="With your Planner" fmt={fmt} hourly={hourlyCad} needed={plan.goal.planner_income_needed} gap={plan.goal.planner_income_gap}
                pay={basis.planner_pay} toDebts={plan.goal.budget} other={plan.goal.other_payments} cost={num(basis.planner_bills) + num(basis.planner_savings)}
                costLabel={num(basis.planner_savings) > 0 ? "bills and fund savings" : "bills"} />
              <IncomeNeeded title="With your actual spending" fmt={fmt} hourly={hourlyCad} needed={plan.goal.income_needed} gap={plan.goal.income_gap}
                pay={basis.pay} toDebts={plan.goal.budget} other={plan.goal.other_payments} cost={basis.living} costLabel="spending" />
            </div>
            <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 10 }}>
              {`Toward these debts: ${fmt(plan.goal.minimums)} minimums + ${fmt(Math.max(plan.goal.extra, 0))} extra. Spending comes from ${source}.`}
            </div>
          </Details>

          <Details title="Debt over time" sub="Chart compared with minimums only">
            <BalanceChart plan={plan} view={view} fmt={fmt} rate={rate} />
          </Details>
          </>}
        </>
      )}

      {worth && show("details") && (
        <Details title="What you own and owe" sub={netWorthLine(worth, fmt, getRate)}>
          <Assets worth={worth} maturities={plan.maturities} fmt={fmt} getRate={getRate} />
        </Details>
      )}

      {plan.actions.length > 0 && show("details") && (
        <Details title="What to look at next" sub={`${plan.actions.length} thing${plan.actions.length === 1 ? "" : "s"}`}>
          {plan.actions.map((a, i) => {
            const fill = text => text.replace(/\{(\w+)\}/g, (_, k) => fmt(a.amounts[k]));
            return (
              <div key={a.title} style={{ display: "flex", gap: 10, padding: "10px 0", borderTop: i ? "1px solid var(--subtle2)" : "none" }}>
                <Icon name={a.level === "warn" ? "warning" : "lightbulb"} size={15} color={a.level === "warn" ? "#d97706" : "var(--accent)"} style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>{fill(a.title)}</div>
                  <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 2, lineHeight: 1.5 }}>{fill(a.text)}</div>
                </div>
              </div>
            );
          })}
        </Details>
      )}

      <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 12 }}>Estimates from your own data to help you decide, not financial advice.</div>
    </div>
  );
}

function Tile({ label, value, color = "var(--text)", strong }) {
  return (
    <div style={{ background: "var(--subtle)", border: "1px solid var(--subtle2)", borderRadius: 10, padding: "10px 7px", minWidth: 0 }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: "var(--muted2)" }}>{label}</div>
      <div style={{ fontSize: strong ? 15 : 14, fontWeight: 800, color, marginTop: 2, whiteSpace: "nowrap", letterSpacing: "-0.3px" }}>{value}</div>
    </div>
  );
}

function Details({ title, sub, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="card" style={{ ...sectionGap, padding: 0, overflow: "hidden" }}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} style={{
        ...tapStyle, width: "100%", background: "none", border: "none", padding: "14px 16px", display: "flex",
        justifyContent: "space-between", alignItems: "center", gap: 10, textAlign: "left", color: "var(--text)",
      }}>
        <span style={{ minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 14, fontWeight: 700 }}>{title}</span>
          {sub && <span style={{ display: "block", fontSize: 12, color: "var(--muted2)", marginTop: 1 }}>{sub}</span>}
        </span>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={16} style={{ flexShrink: 0 }} />
      </button>
      {open && <div style={{ padding: "0 16px 14px" }}>{children}</div>}
    </div>
  );
}

function DebtPicker({ debts, selected, other, fmt, onChange }) {
  const all = debts.map(d => d.id);
  const cards = debts.filter(d => d.is_card).map(d => d.id);
  const loans = debts.filter(d => !d.is_card).map(d => d.id);
  const same = list => list.length === selected.length && list.every(id => selected.includes(id));
  const presets = [["All debts", all], ["Credit cards", cards], ["Loans and EMIs", loans]].filter(([, list]) => list.length > 0);
  const chip = on => ({
    ...tapStyle, minHeight: 40, background: on ? "var(--accent)" : "var(--bg)", color: on ? "var(--accent-ink)" : "var(--text)",
    border: `1px solid ${on ? "var(--accent)" : "var(--border)"}`, borderRadius: 20, padding: "0 12px", fontSize: 13, fontWeight: 600,
    display: "inline-flex", alignItems: "center", gap: 5,
  });
  return (
    <div className="card" style={sectionGap}>
      <div style={{ ...eyebrow, marginBottom: 8 }}>Debts to include</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {presets.map(([label, list]) => (
          <button key={label} onClick={() => onChange(list)} aria-pressed={same(list)} style={chip(same(list))}>{label}</button>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--subtle2)" }}>
        {debts.map(d => {
          const on = selected.includes(d.id);
          return (
            <button key={d.id} aria-pressed={on} onClick={() => onChange(on ? selected.filter(id => id !== d.id) : [...selected, d.id])}
              style={{ ...chip(false), background: on ? "color-mix(in srgb, var(--accent) 10%, transparent)" : "transparent", border: `1px solid ${on ? "var(--accent)" : "var(--border)"}`, color: on ? "var(--text)" : "var(--muted2)" }}>
              <Icon name={on ? "check-circle" : "plus"} size={13} color={on ? "var(--accent)" : undefined} />
              {d.name}
            </button>
          );
        })}
      </div>
      {num(other) > 0 && (
        <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 8, lineHeight: 1.5 }}>
          The others keep getting their {fmt(other)} a month, so that comes out first.
        </div>
      )}
    </div>
  );
}

// Card by card: what you owe, where it has to get to, how much comes off,
// what you pay it this month and when it gets there. Soonest first.
function UsageBreakdown({ cards, hits, target, fmt }) {
  if (!target) return null;
  const list = cards.map(d => {
    const hit = (hits[d.id] || {})[String(target)];
    const goal = Math.floor(num(d.limit) * target / 100);
    return { ...d, hit, goal, off: hit ? hit.amount : Math.max(Math.ceil(num(d.balance) - goal), 0) };
  }).sort((a, b) => {
    const m = x => (x.hit ? (x.hit.months === null ? 9999 : x.hit.months) : 9998);
    return m(a) - m(b);
  });
  const totalOff = list.reduce((t, d) => t + d.off, 0);
  const totalPay = list.reduce((t, d) => t + num(d.payment), 0);
  const cell = { fontSize: 11, color: "var(--muted2)", fontWeight: 600 };
  const val = { fontSize: 14, fontWeight: 700, color: "var(--text)", marginTop: 1, overflowWrap: "anywhere" };
  return (
    <div style={{ marginTop: 12 }}>
      {list.map((d, i) => {
        const done = d.hit && d.hit.months === 0;
        return (
          <div key={d.id} style={{ padding: "10px 0", borderTop: "1px solid var(--subtle2)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14, fontWeight: 600, color: "var(--text)" }}>
              <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{i + 1}. {d.name}</span>
              <span style={{ whiteSpace: "nowrap", fontSize: 13, fontWeight: 700, color: done ? EXTRA : d.hit && d.hit.months === null ? "#dc2626" : "var(--text)" }}>
                {done ? `Already under ${target}%` : !d.hit ? "…" : d.hit.months === null ? "Not reached" : `Under ${target}% by ${monthYear(d.hit.date)}`}
              </span>
            </div>
            <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 2 }}>
              You owe {fmt(d.balance)} of your {fmt(d.limit)} limit ({Math.round(num(d.utilization))}% used)
            </div>
            {!done && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6, marginTop: 8 }}>
                <div><div style={cell}>Bring it down to</div><div style={val}>{fmt(d.goal)}</div></div>
                <div><div style={cell}>Amount to pay off</div><div style={val}>{fmt(d.off)}</div></div>
                <div>
                  <div style={cell}>This month</div>
                  <div style={val}>{fmt(d.payment)}</div>
                  <div style={{ fontSize: 11, color: d.months === 1 ? EXTRA : "var(--muted2)", marginTop: 1 }}>
                    {d.months === 1 ? "Pays it off, with interest"
                      : d.extra >= 1 ? `Minimum ${fmt(d.minimum)} + ${fmt(d.extra)} extra`
                      : "Minimum only for now"}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "10px 0 0", borderTop: "1px solid var(--border)", fontSize: 14, fontWeight: 800, color: "var(--text)" }}>
        <span>Total to pay off</span>
        <span>{fmt(totalOff)}</span>
      </div>
      <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 4 }}>
        You pay {fmt(totalPay)} on these cards this month.
      </div>
      <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 6 }}>
        Extra money goes to one card at a time. When a card is paid off, its payment moves to the next card, so the later ones speed up. Interest can move the dates a little.
      </div>
    </div>
  );
}

function UsageRow({ name, percent, hits, targets, fmt, strong }) {
  return (
    <div style={{ padding: "10px 0", borderTop: "1px solid var(--subtle2)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14, fontWeight: strong ? 700 : 600, color: "var(--text)", marginBottom: 6 }}>
        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{name}</span>
        <span style={{ whiteSpace: "nowrap", color: "var(--muted2)", fontWeight: 600, fontSize: 12 }}>{Math.round(num(percent))}% used</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${targets.length}, minmax(0, 1fr))`, gap: 6 }}>
        {targets.map(t => {
          const hit = hits ? hits[t] : null;
          if (!hit) {                                      // a target just typed: still being worked out
            return (
              <div key={t} style={{ background: "var(--subtle)", border: "1px solid var(--subtle2)", borderRadius: 8, padding: "7px 8px", minWidth: 0 }}>
                <div style={{ fontSize: 11, color: "var(--muted2)", fontWeight: 600 }}>Under {t}%</div>
                <div style={{ fontSize: 14, color: "var(--muted2)", marginTop: 2 }}>…</div>
              </div>
            );
          }
          const done = hit.months === 0;
          return (
            <div key={t} style={{ background: "var(--subtle)", border: "1px solid var(--subtle2)", borderRadius: 8, padding: "7px 8px", minWidth: 0 }}>
              <div style={{ fontSize: 11, color: "var(--muted2)", fontWeight: 600 }}>Under {t}%</div>
              {done ? (
                <div style={{ fontSize: 12, fontWeight: 700, color: EXTRA, marginTop: 2 }}>Already</div>
              ) : (
                <>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "var(--text)", marginTop: 2, overflowWrap: "anywhere" }}>{fmt(hit.amount)}</div>
                  <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 1 }}>{hit.months === null ? "Not reached" : monthYear(hit.date)}</div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function IncomeNeeded({ title, fmt, hourly, needed, gap, pay, toDebts, other, cost, costLabel }) {
  const more = num(gap);
  const hours = hourly && num(hourly) > 0 && more > 0 ? more / num(hourly) : null;
  return (
    <div style={{ flex: "1 1 240px", minWidth: 0 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--muted2)" }}>{title}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: "var(--text)", marginTop: 3, letterSpacing: "-0.4px" }}>
        {fmt(needed)}<span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted2)", letterSpacing: 0 }}> /month after tax</span>
      </div>
      <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 5, lineHeight: 1.55 }}>
        {more > 0
          ? <><strong style={{ color: "var(--text)" }}>{fmt(more)} more a month</strong> than your {fmt(pay)} pay{hours !== null && <>, about <strong style={{ color: "var(--text)" }}>{Math.ceil(hours / (52 / 12))} extra hours a week</strong></>}.</>
          : <>Your {fmt(pay)} pay covers it, with <strong style={{ color: EXTRA }}>{fmt(-more)} to spare</strong>.</>}
        {" "}{fmt(toDebts)} to debts{num(other) > 0 ? ` + ${fmt(other)} other debts` : ""} + {fmt(cost)} {costLabel}.
      </div>
    </div>
  );
}

function Projection({ title, s, fmt, rows }) {
  const [open, setOpen] = useState(null);
  const left = rows.reduce((t, r) => t + r.sign * num(r.amount), 0);
  const line = { display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, padding: "9px 0" };
  return (
    <div>
      <div style={eyebrow}>{title}</div>
      <div style={{ marginTop: 4 }}>
        {rows.map(r => (
          <div key={r.label} style={{ borderBottom: "1px solid var(--subtle2)" }}>
            {r.items?.length ? (
              <button onClick={() => setOpen(open === r.label ? null : r.label)} aria-expanded={open === r.label}
                style={{ ...tapStyle, ...line, width: "100%", background: "none", border: "none", color: "var(--text)", textAlign: "left", paddingLeft: 0, paddingRight: 0 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Icon name={open === r.label ? "chevron-up" : "chevron-down"} size={13} />{r.label}
                </span>
                <strong style={{ whiteSpace: "nowrap" }}>{r.sign < 0 ? "-" : ""}{fmt(r.amount)}</strong>
              </button>
            ) : (
              <div style={{ ...line, color: "var(--text)", paddingLeft: 18 }}>
                <span>{r.label}</span><strong style={{ whiteSpace: "nowrap" }}>{r.sign < 0 ? "-" : ""}{fmt(r.amount)}</strong>
              </div>
            )}
            {open === r.label && (
              <div style={{ padding: "0 0 8px 18px" }}>
                {r.items.map((item, i) => (
                  <div key={`${item.label}-${i}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 12, color: "var(--muted2)", padding: "3px 0" }}>
                    <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{item.label}</span>
                    <span style={{ whiteSpace: "nowrap" }}>{num(item.amount) < 0 ? `-${fmt(-num(item.amount))}` : fmt(item.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <div style={{ ...line, fontWeight: 700, color: "var(--text)", paddingLeft: 18, fontSize: 14 }}>
          <span>{left >= 0 ? "Extra left each month" : "Short each month"}</span>
          <span style={{ whiteSpace: "nowrap", color: left >= 0 ? EXTRA : "#dc2626" }}>{left < 0 ? "-" : ""}{fmt(Math.abs(left))}</span>
        </div>
      </div>
      <div style={{ fontSize: 12, color: "var(--muted2)", lineHeight: 1.5 }}>
        {s.months ? `Done by ${monthYear(s.date)} if it all goes to the debts you chose.` : "Not enough to pay the debts off this way."}
      </div>
    </div>
  );
}

// One axis, two lines: the chosen scenario, and minimums only for comparison.
const LINE_CHOSEN = "#0070f3";
const LINE_MINIMUMS = "#d97706";

function BalanceChart({ plan, view, fmt, rate }) {
  const data = useMemo(() => {
    const chosen = plan.scenarios[view].balances;
    const mins = plan.scenarios.minimums.balances;
    const start = new Date(`${plan.as_of}T12:00:00`);
    const months = Math.min(view === "minimums" ? mins.length : chosen.length, 180);
    const step = Math.max(1, Math.ceil(months / 60));
    const points = [];
    for (let m = 0; m <= months; m += step) {
      const d = new Date(start.getFullYear(), start.getMonth() + m, 1);
      const label = d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
      const at = list => (m === 0 ? plan.total_debt : list[m - 1] ?? 0) * rate;
      points.push(view === "minimums"
        ? { label, minimums: at(mins) }
        : { label, chosen: at(chosen), minimums: at(mins) });
    }
    return points;
  }, [plan, view, rate]);

  const compact = v => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v);
  return (
    <div style={{ width: "100%", height: 220 }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 6, right: 10, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border2)" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted2)" }} tickLine={false} axisLine={{ stroke: "var(--border)" }} minTickGap={50} />
          <YAxis tickFormatter={compact} tick={{ fontSize: 11, fill: "var(--muted2)" }} tickLine={false} axisLine={false} width={44} />
          <Tooltip
            formatter={(v, name) => [fmt(v / rate), name]}
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--text)" }}
            labelStyle={{ color: "var(--muted2)", marginBottom: 2 }} />
          <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: "var(--muted2)" }} />
          {view !== "minimums" && <Line type="monotone" dataKey="chosen" name={SCENARIOS[view]} stroke={LINE_CHOSEN} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />}
          <Line type="monotone" dataKey="minimums" name="Minimums only" stroke={LINE_MINIMUMS} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function worthTotals(worth, getRate) {
  const toCad = (v, cur) => {
    const r = cur === "CAD" ? 1 : getRate(cur);
    return r ? num(v) / r : 0;
  };
  const banks = worth.banks.reduce((s, b) => s + num(b.balance), 0);
  const invest = worth.investments.reduce((s, i) => s + toCad(i.worth, i.currency), 0);
  const debts = worth.debts.reduce((s, d) => s + num(d.balance), 0);
  return { banks, invest, debts, total: banks + invest - debts, toCad };
}

function netWorthLine(worth, fmt, getRate) {
  const { total } = worthTotals(worth, getRate);
  return `Net worth ${total < 0 ? `-${fmt(-total)}` : fmt(total)}`;
}

function Assets({ worth, maturities, fmt, getRate }) {
  const { banks, invest, debts, total, toCad } = worthTotals(worth, getRate);
  const rows = [
    { label: "Bank balances", value: fmt(banks) },
    { label: "Investments", value: fmt(invest) },
    { label: "Debts", value: `-${fmt(debts)}` },
    { label: "Net worth", value: total < 0 ? `-${fmt(-total)}` : fmt(total), strong: true },
  ];
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
        {rows.map(r => (
          <div key={r.label} style={{ flex: "1 1 120px" }}>
            <div style={{ fontSize: 12, color: "var(--muted2)", fontWeight: 600 }}>{r.label}</div>
            <div style={{ fontSize: 17, fontWeight: r.strong ? 800 : 700, color: "var(--text)", marginTop: 3 }}>{r.value}</div>
          </div>
        ))}
      </div>
      {maturities.length > 0 && (
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--subtle2)", fontSize: 12, color: "var(--muted2)", lineHeight: 1.7 }}>
          <div style={{ fontWeight: 600, color: "var(--text)" }}>Maturing in the next year</div>
          {maturities.map(m => (
            <div key={`${m.name}-${m.date}`}>{m.name}: {m.amount ? fmt(toCad(m.amount, m.currency)) : "amount not set"} on {monthYear(m.date)}</div>
          ))}
        </div>
      )}
    </>
  );
}


// What if I worked more, spent less, or paid a lump sum: the new debt-free date
// beside the one for the plan you're looking at.
function WhatIf({ plan, whatif, setWhatif, hourlyCad, currency, fmt, updating }) {
  const w = plan.whatif;
  const base = plan.scenarios[w?.base || (plan.basis.entered ? "pace" : "planner")];
  const field = { width: "100%", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, padding: "10px 11px",
                  fontSize: 14, color: "var(--text)", fontFamily: "inherit", boxSizing: "border-box" };
  const input = (key, label, placeholder, disabled) => (
    <div style={{ flex: "1 1 140px", minWidth: 0 }}>
      <label htmlFor={`wi-${key}`} style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--muted2)", marginBottom: 5 }}>{label}</label>
      <input id={`wi-${key}`} type="number" min="0" inputMode="decimal" value={whatif[key]} disabled={disabled} placeholder={placeholder}
        onChange={e => setWhatif(x => ({ ...x, [key]: e.target.value }))} style={{ ...field, opacity: disabled ? 0.5 : 1 }} />
    </div>
  );
  const sooner = w && base?.months && w.months ? base.months - w.months : null;
  const saved = w && base?.interest && w.interest ? parseFloat(base.interest) - parseFloat(w.interest) : null;
  const when = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });

  return (
    <div className="card" style={{ marginBottom: 12, opacity: updating ? 0.6 : 1, transition: "opacity 0.15s" }}>
      <div className="card-title" style={{ marginBottom: 2 }}>What if…</div>
      <div style={{ fontSize: 12, color: "var(--muted2)", marginBottom: 12 }}>
        Try more hours, less spending or a one-time payment, and see how much sooner you'd be debt-free.
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {input("hours", "Extra hours a week", hourlyCad ? "e.g. 5" : "Set your hourly pay first", !hourlyCad)}
        {input("cut", `Spend less a month (${currency})`, "e.g. 200")}
        {input("lump", `One-time payment (${currency})`, "e.g. 1000")}
      </div>
      {!hourlyCad && <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 6 }}>Extra hours use your take-home per hour: set it under "Change my goal or amount".</div>}
      {w && base && (
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--subtle2)" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 15, color: "var(--muted2)", textDecoration: "line-through" }}>{base.months ? when(base.date) : "Not reached"}</span>
            <span style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.5px" }}>{w.months ? when(w.date) : "Not reached"}</span>
          </div>
          <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 4, lineHeight: 1.6 }}>
            {sooner > 0 && <strong style={{ color: "var(--pos-text)" }}>{sooner} month{sooner === 1 ? "" : "s"} sooner</strong>}
            {sooner > 0 && saved > 0 && " · "}
            {saved > 0 && <strong style={{ color: "var(--pos-text)" }}>{fmt(saved)} less interest</strong>}
            {!(sooner > 0) && !(saved > 0) && "No change yet: try a bigger amount."}
            {w.extra > 0 && <span style={{ display: "block" }}>Paying {fmt(w.budget)} a month toward debts ({fmt(w.extra)} more than now){w.lump > 0 ? `, after a ${fmt(w.lump)} payment` : ""}.</span>}
            {!(w.extra > 0) && w.lump > 0 && <span style={{ display: "block" }}>After a one-time {fmt(w.lump)} payment to your highest-rate debt.</span>}
          </div>
        </div>
      )}
    </div>
  );
}

