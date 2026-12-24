import { useEffect, useMemo, useState } from "react";
import Icon from "./Icon";
import UsagePlan from "./UsagePlan";
import { financialPlannerAPI } from "../utils/api";

// Analytics → Your plan. The answer comes first: when you're done, what to pay
// each month and where the extra goes. Everything else opens on demand.
// The server does the sums, in CAD; this shows them in the app's currency.
const YEARS = [1, 2, 3, 4, 5, 7, 10, 15];
// "Actual spending", "Your amount" and "Minimums only" were taken out (2026-12): the Planner is the plan.
const SCENARIOS = { planner: "Your Planner", goal: "Your goal" };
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

// How the Planner pays the cards (saved to the account).
const STRATEGIES = [
  ["avalanche", "Avalanche", "Extra goes to the highest interest first. Debt-free soonest, least interest."],
  ["usage", "Card usage", "Every card comes down step by step each month. Better for your credit score."],
  ["double", "Double minimums", "Every card pays twice its bank minimum, with a least amount per card you can set in the Planner; the rest of the card plan's monthly budget goes to one loan you pick."],
];
const addMonthsIso = n => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };

export default function YourPlan({ formatAmount, getRate = c => (c === "CAD" ? 1 : null), currency = "CAD" }) {
  const money = v => formatAmount ? formatAmount(num(v)) : `$${num(v).toFixed(2)}`;
  // Whole amounts: these are estimates, and cents would suggest otherwise.
  const fmt = v => money(Math.round(num(v))).replace(/\.00$/, "");
  const rate = currency === "CAD" ? 1 : (getRate(currency) || 1);

  // Saved in CAD, so they follow the app's currency.
  const [years, setYears] = useState(() => parseInt(load("glacier_plan_years"), 10) || 3);
  // "Your amount" is gone: an amount typed for it before is forgotten.
  useEffect(() => { save("glacier_plan_budget", null); }, []);
  const [hourlyCad, setHourlyCad] = useState(() => load("glacier_plan_hourly"));
  const [hourlyText, setHourlyText] = useState("");
  const [chosen, setChosen] = useState(null);       // the scenario shown
  const [debtIds, setDebtIds] = useState(() => load("glacier_plan_debts") || "");   // "" = all
  // How the Planner pays the cards (on the account, not this device).
  const [strategy, setStrategy] = useState(null);
  const [strategyErr, setStrategyErr] = useState("");
  const [planKey, setPlanKey] = useState(0);
  const [leftover, setLeftover] = useState({ debt: null, choices: [] });   // double minimums: where the rest goes
  const takeStrategy = d => { setStrategy(d.strategy || "avalanche"); setLeftover({ debt: d.leftover_debt, choices: d.leftover_choices || [] }); };
  useEffect(() => { financialPlannerAPI.getUsagePlan().then(takeStrategy).catch(() => {}); }, []);
  async function chooseStrategy(mode, leftoverId) {
    if (mode === strategy && leftoverId === undefined) return;
    setStrategyErr("");
    try {
      takeStrategy(await financialPlannerAPI.saveCardPlan({ strategy: mode, ...(leftoverId ? { leftover_debt: leftoverId } : {}) }));
      setPlanKey(k => k + 1);                       // the plan below follows it
    }
    catch (e) { setStrategyErr(e.message || "Couldn't change it."); }
  }
  const [payDownCad, setPayDownCad] = useState(() => load("glacier_plan_paydown") || "");
  const [payDownText, setPayDownText] = useState("");
  // What if: typed in the app's currency; extra hours use the take-home hourly rate.
  const [whatif, setWhatif] = useState({ hours: "", cut: "", lump: "" });
  const [plan, setPlan] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");

  const whatifExtraCad = Math.max(num(whatif.hours) * num(hourlyCad) * 52 / 12 + num(whatif.cut) / rate, 0);
  const whatifLumpCad = Math.max(num(whatif.lump) / rate, 0);
  const typed = cad => (cad === null || cad === "" ? "" : String(Math.round(num(cad) * rate * 100) / 100));
  useEffect(() => {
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
      financialPlannerAPI.getOutlook({ targetMonths: years * 12, debts: debtIds,
                                       whatifExtra: whatifExtraCad, whatifLump: whatifLumpCad })
        .then(p => { if (live) { setPlan(p); setError(""); setUpdating(false); } })
        .catch(() => { if (live) { setError("Couldn't load your plan. Try again in a moment."); setUpdating(false); } });
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [years, debtIds, whatifExtraCad, whatifLumpCad, planKey]);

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
  const tabs = Object.keys(SCENARIOS);
  const view = tabs.includes(chosen) ? chosen : "planner";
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
  const usageMode = strategy === "usage";
  // On double minimums the Planner tab shows the Planner's own payments: a card's doubling isn't "extra".
  const double = view === "planner" ? plan.double : null;
  const partOf = d => double?.parts?.[d.id] || { minimum: d.minimum, doubling: 0, extra: d.extra };
  const totalDoubling = rows.reduce((t, d) => t + partOf(d).doubling, 0);
  const cardMin = d => `${fmt(d.minimum)} min`;
  const isDouble = d => Math.abs(partOf(d).doubling - partOf(d).minimum) < 0.01;
  // On the usage plan the card usage months come from the Planner's own card plan (as the Debt plan and Aurora).
  const fromPlanner = usageMode && !!plan.planner_utilization;
  const choice = on => ({
    ...tapStyle, flex: "1 1 160px", textAlign: "left", borderRadius: 10, padding: "10px 12px", minHeight: 44,
    background: on ? "var(--accent-bg)" : "transparent", color: on ? "var(--accent-text)" : "var(--text)",
    border: `1px solid ${on ? "var(--accent)" : "var(--border)"}`,
  });
  const dim = { ...sectionGap, opacity: updating ? 0.6 : 1, transition: "opacity 0.15s" };

  return (
    <div style={{ marginBottom: 28 }}>
      {!plan.has_debts ? (
        <div className="card" style={{ ...sectionGap, fontSize: 14, fontWeight: 600, color: EXTRA }}>
          No active debts in your Planner. You're debt-free.
        </div>
      ) : (
        <>
          {/* How the cards get paid: a setting on the account, the Planner follows it */}
          <div className="card" style={sectionGap}>
            <div style={{ ...eyebrow, marginBottom: 8 }}>How to pay the cards</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {STRATEGIES.map(([id, label, text]) => (
                <button key={id} onClick={() => chooseStrategy(id)} aria-pressed={strategy === id} disabled={!strategy} style={choice(strategy === id)}>
                  <span style={{ display: "block", fontSize: 14, fontWeight: 700 }}>{label}</span>
                  <span style={{ display: "block", fontSize: 12, color: "var(--muted2)", marginTop: 2, lineHeight: 1.4 }}>{text}</span>
                </button>
              ))}
            </div>
            {strategy === "double" && (
              <label style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13, marginTop: 10 }}>
                What's left over goes to
                <select value={leftover.debt?.id || ""} onChange={e => chooseStrategy("double", Number(e.target.value))}
                  aria-label="Debt that gets what's left over"
                  style={{ padding: "6px 8px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--card)", color: "var(--text)", fontSize: 13 }}>
                  {!leftover.debt && <option value="">Pick a debt</option>}
                  {leftover.choices.map(d => <option key={d.id} value={d.id}>{d.name} ({Number(d.rate)}%)</option>)}
                </select>
                <span style={{ fontSize: 12, color: "var(--muted2)" }}>Other debts keep their own payments.</span>
              </label>
            )}
            <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 8 }}>
              The Planner's Payments follow this.
              {strategyErr && <span style={{ color: "#dc2626" }}> {strategyErr}</span>}
            </div>
          </div>

          {usageMode && <UsagePlan fmt={fmt} />}

          {/* Which money the plan is based on */}
          <div style={{ ...sectionGap, display: "flex", gap: 6, overflowX: "auto", WebkitOverflowScrolling: "touch", paddingBottom: 2 }}>
            {tabs.map(id => (
              <button key={id} onClick={() => setChosen(id)} aria-pressed={view === id} style={{
                ...tapStyle, flex: "0 0 auto", minHeight: 40, background: view === id ? "var(--accent)" : "var(--card)", color: view === id ? "var(--accent-ink)" : "var(--text)",
                border: `1px solid ${view === id ? "var(--accent)" : "var(--border)"}`, borderRadius: 20, padding: "0 14px", fontSize: 13, fontWeight: 600,
              }}>{SCENARIOS[id]}</button>
            ))}
          </div>

          {/* The answer */}
          <div className="card" style={dim}>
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
              {double ? <Tile label="Doubling cards" value={fmt(totalDoubling)} />
                      : <Tile label="Extra" value={fmt(totalExtra)} color={totalExtra >= 1 ? EXTRA : undefined} />}
            </div>
            {double && (
              <div style={{ fontSize: 14, color: "var(--text)", marginTop: 12, lineHeight: 1.5 }}>
                Every card pays double its minimum{double.base > 0 ? `, at least ${fmt(double.base)}` : ""}.{" "}
                {extraTo.length > 0
                  ? <>The leftover goes to {extraTo.map((d, i) => (
                      <span key={d.id}>{i > 0 ? ", then " : ""}<strong>{d.name}</strong> (<strong style={{ color: EXTRA }}>{fmt(d.extra)}</strong>)</span>
                    ))}.</>
                  : double.leftover_to ? `Nothing is left over for ${double.leftover_to} next month.` : null}
              </div>
            )}
            {!double && plan.double && (
              <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 10, lineHeight: 1.5 }}>
                This is what your goal would take, paying the highest interest first. Your Planner is on double minimums.
              </div>
            )}
            {!usageMode && !double && extraTo.length > 0 && (
              <div style={{ fontSize: 14, color: "var(--text)", marginTop: 12, lineHeight: 1.5 }}>
                Put the extra on {extraTo.map((d, i) => (
                  <span key={d.id}>{i > 0 ? ", then " : ""}<strong>{d.name}</strong> (<strong style={{ color: EXTRA }}>{fmt(d.extra)}</strong>)</span>
                ))}.
              </div>
            )}
            {usageMode && (
              <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 10, lineHeight: 1.5 }}>
                This date is worked out paying highest interest first. The card usage plan above spreads the money across the cards, so it can take a little longer.
              </div>
            )}
          </div>

          <Details title="Compare plans" sub="Just a look: your plan stays the same">
            <ComparePlans key={`${planKey}-${debtIds}`} debts={debtIds} fmt={fmt} />
          </Details>

          {/* Each debt (the card usage plan has its own list) */}
          {!usageMode && (
            <div className="card" style={dim}>
              <div className="card-title" style={{ marginBottom: 2 }}>What to pay on each debt</div>
              <div style={{ fontSize: 12, color: "var(--muted2)", marginBottom: 6 }}>
                {double ? "Next month, the same as your Planner. Payments change as debts finish." : "Next month. When one finishes, its payment moves to the next."}
              </div>
              {rows.map(d => (
                <div key={d.id} style={{ padding: "10px 0", borderTop: "1px solid var(--subtle2)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text)", minWidth: 0, overflowWrap: "anywhere" }}>{d.name}</div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: "var(--text)", whiteSpace: "nowrap" }}>{fmt(d.payment)}</div>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", fontSize: 12, color: "var(--muted2)", marginTop: 2 }}>
                    <span>{fmt(d.balance)} at {d.rate}%{d.months ? ` · done ${monthYear(d.date)}` : ""}</span>
                    <span style={{ whiteSpace: "nowrap" }}>
                      {partOf(d).doubling >= 0.01
                        ? (isDouble(d) ? `double the ${cardMin(d)}` : `${cardMin(d)} + ${fmt(partOf(d).doubling)}`)
                        : cardMin(d)}{d.extra >= 1 && <strong style={{ color: EXTRA }}> + {fmt(d.extra)} extra</strong>}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Everything else opens on demand */}
          <Details title="What if I pay more?" sub="More hours, less spending, a one-time payment or an amount to clear">
            <WhatIf plan={plan} whatif={whatif} setWhatif={setWhatif} hourlyCad={hourlyCad} currency={currency}
              fmt={fmt} updating={updating} plain />
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--subtle2)" }}>
              <div style={{ maxWidth: 260 }}>
                <label style={labelStyle} htmlFor="plan-paydown">When will I have paid off ({currency})</label>
                <input id="plan-paydown" type="number" min="0" inputMode="decimal" style={fieldStyle} value={payDownText} placeholder="e.g. 5000"
                  onChange={e => changeMoney(e.target.value, setPayDownText, setPayDownCad, "glacier_plan_paydown")} />
              </div>
              {payDownGoal > 0 && (
                <div style={{ marginTop: 10, opacity: updating ? 0.6 : 1 }}>
                  <div style={{ fontSize: 22, fontWeight: 800, color: payDownMonth > 0 ? "var(--text)" : "#dc2626" }}>
                    {payDownGoal > chosenTotal ? "More than you owe" : payDownMonth > 0 ? monthYear(addMonthsIso(payDownMonth)) : "Not reached"}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 2 }}>
                    {payDownMonth > 0 ? `${duration(payDownMonth)}, paying ${fmt(totalPayment)} a month (${fmt(totalExtra + totalDoubling)} above the minimums).`
                                      : `You owe ${fmt(chosenTotal)} on these debts.`}
                  </div>
                </div>
              )}
            </div>
          </Details>

          {(usage => usage && withLimits.length > 0 && (
            <Details title="Card usage, card by card" sub={overall !== null ? `${Math.round(overall)}% of your limits used now` : undefined}>
              <div style={{ fontSize: 12, color: "var(--muted2)", marginBottom: 6 }}>
                The amount to pay down and when you'd get there. Under 30% is the common credit score guideline.
                {fromPlanner ? " The months follow your card usage plan, the same as the Debt plan and Aurora."
                             : double ? " The months follow your double minimums plan."
                             : " The months are an estimate paying highest interest first."}
                {noLimit > 0 && " Cards without a limit in the Planner aren't included."}
              </div>
              <UsageRow name="All cards" percent={overall} hits={usage.overall} targets={plan.utilization_targets} fmt={fmt} strong />
              {withLimits.map(d => usage.cards[d.id] && (
                <UsageRow key={d.id} name={d.name} percent={d.utilization} hits={usage.cards[d.id]} targets={plan.utilization_targets} fmt={fmt} />
              ))}
            </Details>
          ))(fromPlanner ? plan.planner_utilization : s.utilization)}

          <Details title="Debts to include" sub={selected.length === allIds.length ? "All debts" : `${selected.length} of ${allIds.length} debts`}>
            <DebtPicker debts={plan.all_debts} selected={selected} other={plan.other_payments} fmt={fmt} onChange={chooseDebts} plain />
          </Details>
          <Details title="Change my goal" sub={`Goal: ${years} year${years === 1 ? "" : "s"}`}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <div style={{ flex: "1 1 130px" }}>
                <label style={labelStyle} htmlFor="plan-years">Goal: debt-free in</label>
                <select id="plan-years" style={fieldStyle} value={years}
                  onChange={e => { const y = parseInt(e.target.value, 10); setYears(y); save("glacier_plan_years", String(y)); }}>
                  {YEARS.map(y => <option key={y} value={y}>{y} year{y === 1 ? "" : "s"}</option>)}
                </select>
              </div>
              <div style={{ flex: "1 1 130px" }}>
                <label style={labelStyle} htmlFor="plan-hourly">Take-home per hour ({currency})</label>
                <input id="plan-hourly" type="number" min="0" inputMode="decimal" style={fieldStyle} value={hourlyText} placeholder="Optional"
                  onChange={e => changeMoney(e.target.value, setHourlyText, setHourlyCad, "glacier_plan_hourly")} />
              </div>
            </div>
          </Details>

          <Details title="Where the money comes from" sub="Pay, bills and what's left over">
            <Projection title="With your Planner" s={plan.scenarios.planner} fmt={fmt} note={plan.double && plan.scenarios.planner.months
              ? `Done by ${monthYear(plan.scenarios.planner.date)} on double minimums, which may not use all of this.` : undefined} rows={[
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

        </>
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

// Each way of paying the cards, side by side. Loaded when opened; nothing is switched.
function ComparePlans({ debts, fmt }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    financialPlannerAPI.comparePlans(debts).then(d => { if (live) setData(d); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [debts]);
  if (error) return <div style={{ fontSize: 13, color: "#dc2626" }}>Couldn't compare the plans. Close this and open it again.</div>;
  if (!data) return <div style={{ fontSize: 13, color: "var(--muted2)" }}>Working through every month of each plan...</div>;
  const soonest = Math.min(...data.plans.filter(p => p.months).map(p => p.months));
  const line = { display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, marginTop: 5, color: "var(--muted2)" };
  const value = { color: "var(--text)", fontWeight: 600, whiteSpace: "nowrap" };
  return (
    <div>
      {data.plans.map(p => (
        <div key={p.id} style={{ border: `1px solid ${p.current ? "var(--accent)" : "var(--border)"}`, borderRadius: 10, padding: "12px 14px", marginBottom: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>{(STRATEGIES.find(s => s[0] === p.id) || [])[1]}</span>
            <span style={{ fontSize: 12, fontWeight: 600, color: p.current ? "var(--accent-text)" : EXTRA }}>
              {[p.current && "Your plan now", p.months && p.months === soonest && "Soonest"].filter(Boolean).join(" · ")}
            </span>
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: p.months ? "var(--text)" : "#dc2626", marginTop: 2 }}>
            {p.months ? monthYear(p.date) : "Not reached"}
          </div>
          <div style={line}><span>Interest still to pay</span><span style={value}>{p.months ? fmt(p.interest) : "—"}</span></div>
          <div style={line}><span>To debts next month</span><span style={value}>{fmt(p.payment)}</span></div>
          {p.unused >= 1 && <div style={line}><span>Left unplanned next month</span><span style={value}>{fmt(p.unused)}</span></div>}
        </div>
      ))}
      <div style={{ fontSize: 12, color: "var(--muted2)", lineHeight: 1.5 }}>
        Every plan starts next month. Worked out from your Planner, month by month, with no new card spending.
        {data.current !== "double" && " It can differ a little from the estimate above."}
        {" "}To switch, use "How to pay the cards" at the top.
      </div>
    </div>
  );
}

function DebtPicker({ debts, selected, other, fmt, onChange, plain }) {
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
    <div className={plain ? undefined : "card"} style={plain ? undefined : sectionGap}>
      {!plain && <div style={{ ...eyebrow, marginBottom: 8 }}>Debts to include</div>}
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

function Projection({ title, s, fmt, rows, note }) {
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
        {note || (s.months ? `Done by ${monthYear(s.date)} if it all goes to the debts you chose.` : "Not enough to pay the debts off this way.")}
      </div>
    </div>
  );
}

// One axis, two lines: the chosen scenario, and minimums only for comparison.
function WhatIf({ plan, whatif, setWhatif, hourlyCad, currency, fmt, updating, plain }) {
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
    <div className={plain ? undefined : "card"} style={{ marginBottom: plain ? 0 : 12, opacity: updating ? 0.6 : 1, transition: "opacity 0.15s" }}>
      {!plain && <div className="card-title" style={{ marginBottom: 2 }}>What if…</div>}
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

