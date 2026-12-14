import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";

// Card usage plan: a target for each month ("December 90%, January 85%..."),
// where the cards are against this month's target, and what to pay each card
// this month to get there. Aurora reads the same plan for the daily brief.

const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const monthName = key => new Date(`${key}-15T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });
const nextMonths = n => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + i); return monthKey(d); });
const eyebrow = { fontSize: 11, fontWeight: 600, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px" };
const ordinal = n => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${!teen && n % 10 === 1 ? "st" : !teen && n % 10 === 2 ? "nd" : !teen && n % 10 === 3 ? "rd" : "th"}`;
};

export default function UsagePlan({ fmt }) {
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [openMonth, setOpenMonth] = useState(null);     // month-by-month row opened to show each card
  const [stepStart, setStepStart] = useState("90");      // the rule: start, lower by, stop at
  const [stepBy, setStepBy] = useState("3");
  const [stopAt, setStopAt] = useState("30");

  useEffect(() => { financialPlannerAPI.getUsagePlan().then(setData).catch(() => setErr("Couldn't load your card usage plan.")); }, []);
  if (!data) return err ? <div className="card" style={{ marginBottom: 12, fontSize: 13, color: "#dc2626" }}>{err}</div> : null;

  const months = nextMonths(6);
  const saved = Object.fromEntries(data.plan.map(p => [p.month, p.target]));
  const byHand = new Set(data.plan.filter(p => p.by_hand).map(p => p.month));
  const rule = data.rule;
  // What the rule in the boxes gives month i (0 = this month).
  const ruleAt = i => {
    const st = parseInt(stepStart, 10), by = parseInt(stepBy, 10), fl = parseInt(stopAt || "0", 10) || 0;
    return st >= 1 && by >= 1 ? Math.max(st - by * i, Math.min(fl, st)) : null;
  };
  function startEdit() {
    if (rule) { setStepStart(String(rule.start)); setStepBy(String(rule.step)); setStopAt(String(rule.floor)); }
    else if (data.plan.length) {
      const a = data.plan[0].target, b = data.plan[1] ? data.plan[0].target - data.plan[1].target : 3;
      setStepStart(String(a || 90)); setStepBy(String(b > 0 ? b : 3)); setStopAt("30");
    }
    // Months set by hand keep their value; the rest follow the rule.
    setDraft(Object.fromEntries(months.filter(m => byHand.has(m)).map(m => [m, String(saved[m])])));
    setEdit(true); setErr("");
  }
  async function save() {
    const st = parseInt(stepStart, 10), by = parseInt(stepBy, 10), fl = parseInt(stopAt || "0", 10) || 0;
    if (!(st >= 1 && st <= 100 && by >= 1 && by <= 50 && fl >= 0 && fl <= st)) {
      setErr("Start between 1 and 100%, lower by 1 to 50% a month, and stop between 0% and the start."); return;
    }
    // A month typed differently from the rule is kept as set by hand.
    const targets = {};
    months.forEach((m, i) => { const v = draft[m]; if (v !== undefined && v !== "" && Number(v) !== ruleAt(i)) targets[m] = Number(v); });
    setBusy(true);
    try {
      setData(await financialPlannerAPI.saveCardPlan({ rule: { start: st, step: by, floor: fl },
                                                       ...(Object.keys(targets).length ? { targets } : {}) }));
      setEdit(false);
    }
    catch (e) { setErr(e.message || "Couldn't save."); }
    finally { setBusy(false); }
  }

  const target = data.this_month_target;

  // This month's card payments as the Planner has them (ticked = paid).
  const planner = (data.planner_payments || []).length ? data.planner_payments : null;
  const plannerLeft = planner ? planner.reduce((t, p) => t + Math.max(Number(p.left), 0), 0) : 0;
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <div style={eyebrow}>Card usage plan</div>
        {!edit && <button className="btn-secondary" style={{ padding: "6px 12px", fontSize: 13 }} onClick={startEdit}>{data.plan.length ? "Adjust" : "Set targets"}</button>}
      </div>

      {edit ? (
        <>
          <div style={{ fontSize: 12, color: "var(--muted2)", margin: "6px 0 10px" }}>The highest share of your card limits to use each month. Set it once: every month after works itself out. Change a month below only if you want that one month different.</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13, marginBottom: 12 }}>
            Start at
            <input className="input" type="number" min="1" max="100" inputMode="numeric" value={stepStart} onChange={e => setStepStart(e.target.value)}
              aria-label="This month's target %" style={{ width: 70 }} />
            % and lower by
            <input className="input" type="number" min="1" max="50" inputMode="numeric" value={stepBy} onChange={e => setStepBy(e.target.value)}
              aria-label="How much lower each month %" style={{ width: 60 }} />
            % a month, stop at
            <input className="input" type="number" min="0" max="100" inputMode="numeric" value={stopAt} onChange={e => setStopAt(e.target.value)}
              aria-label="Where to stop %" style={{ width: 60 }} />
            % <span style={{ color: "var(--muted2)" }}>(0 = until paid off)</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(100px, 1fr))", gap: 8 }}>
            {months.map(m => (
              <div key={m}>
                <label className="label" htmlFor={`usage-${m}`}>{monthName(m)}</label>
                <div style={{ position: "relative" }}>
                  <input id={`usage-${m}`} className="input" type="number" min="0" max="100" inputMode="numeric"
                    value={draft[m] !== undefined ? draft[m] : (ruleAt(months.indexOf(m)) ?? "")}
                    onChange={e => setDraft({ ...draft, [m]: e.target.value })}
                    style={{ paddingRight: 26, fontWeight: draft[m] !== undefined && Number(draft[m]) !== ruleAt(months.indexOf(m)) ? 700 : 400 }} />
                  <span style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", color: "var(--muted2)", fontSize: 13 }}>%</span>
                </div>
              </div>
            ))}
          </div>
          {err && <div style={{ fontSize: 12, color: "#dc2626", marginTop: 8 }}>{err}</div>}
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button className="btn-primary" style={{ padding: "9px 16px" }} disabled={busy} onClick={save}>{busy ? "Saving..." : "Save"}</button>
            <button className="btn-secondary" style={{ padding: "9px 16px" }} onClick={() => setEdit(false)}>Cancel</button>
          </div>
        </>
      ) : !data.plan.length ? (
        <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 6 }}>Set a usage target for each month (e.g. 90%, then 85%, then 80%) to see what to pay each card.</div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "8px 0 4px" }}>
            {data.plan.map(p => (
              <span key={p.month} style={{ fontSize: 12, fontWeight: 600, padding: "4px 10px", borderRadius: 20, border: "1px solid var(--border)",
                                           background: p.target === target && p.month === months[0] ? "var(--accent-bg)" : "transparent" }}>
                {monthName(p.month)}: {p.target ? `${p.target}%` : "paid off"}{p.by_hand ? " ✎" : ""}
              </span>
            ))}
          </div>
          {rule && (
            <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 6 }}>
              {rule.start}% from {monthName(rule.from)}, {rule.step}% lower each month, {rule.floor ? `stopping at ${rule.floor}%` : "until the cards are paid off"}. Every month works itself out{byHand.size ? "; ✎ = set by hand" : ""}.
            </div>
          )}
          {target ? (
            <>
              {planner ? (
                <>
                  <div style={{ fontSize: 14, marginTop: 10 }}>
                    Cards at <b>{Math.round(data.usage_percent)}%</b> now, target <b>{target}%</b> this month.{" "}
                    {plannerLeft > 0
                      ? <>After the {fmt(plannerLeft)} still to pay they end at <b>{Math.round(data.usage_after_planner)}%</b>.</>
                      : <>Everything's paid.</>}{" "}
                    {data.on_track_with_planner ? <span style={{ color: "#059669", fontWeight: 600 }}>On track.</span>
                      : <span style={{ color: "var(--warn-text)", fontWeight: 600 }}>Still over the target.</span>}
                  </div>
                  <div style={{ marginTop: 10 }}>
                    <div style={eyebrow}>This month's card payments (from the Planner)</div>
                    {planner.map(p => {
                      const left = Number(p.left), done = left <= 0;
                      return (
                        <div key={p.debt_id} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 0", borderTop: "1px solid var(--subtle2)" }}>
                          <span style={{ minWidth: 0 }}>
                            <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{p.name}</span>
                            <span style={{ display: "block", fontSize: 12, color: "var(--muted2)" }}>
                              {p.items.map(i => `${(i.label.startsWith(p.name) ? i.label.slice(p.name.length).trim() : i.label) || "Payment"} ${fmt(Number(i.amount))}${i.paid ? " ✓" : ""}`).join(" · ")}
                              {p.due_day ? ` · due the ${ordinal(p.due_day)}` : ""}
                            </span>
                          </span>
                          <span style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                            <span style={{ display: "block", fontSize: 15, fontWeight: 800, color: done ? "#059669" : "var(--text)" }}>
                              {done ? `Paid ${fmt(Number(p.paid))}` : `${fmt(left)} left`}
                            </span>
                            {!done && Number(p.paid) > 0 && <span style={{ display: "block", fontSize: 11, color: "var(--muted2)" }}>{fmt(Number(p.paid))} paid</span>}
                          </span>
                        </div>
                      );
                    })}
                    <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 6 }}>
                      The same payments as the Planner's checklist; tick them there or in Upcoming. ✓ = paid.
                    </div>
                  </div>
                </>
              ) : (<>
              <div style={{ fontSize: 14, marginTop: 10 }}>
                Cards at <b>{Math.round(data.usage_percent)}%</b> now, target <b>{target}%</b> this month.{" "}
                {data.on_track ? <span style={{ color: "#059669", fontWeight: 600 }}>You're under it.</span>
                  : <>Pay <b>{fmt(Number(data.to_pay_off_this_month))}</b> off the cards to get there.</>}
              </div>
              {!data.on_track && (data.payments || []).length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div style={eyebrow}>Pay this month</div>
                  {data.payments.map(p => (
                    <div key={p.name} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 0", borderTop: "1px solid var(--subtle2)" }}>
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{p.name}</span>
                        <span style={{ display: "block", fontSize: 12, color: "var(--muted2)" }}>
                          {p.below_statement ? `Up since the statement (${fmt(Number(p.below_statement.statement_balance))}): at least ${fmt(Number(p.below_statement.at_least))} to end ${fmt(Number(p.below_statement.aim))} or lower`
                            : Number(p.extra) > 0 ? `Minimum ${fmt(Number(p.minimum))} + ${fmt(Number(p.extra))} extra` : "Minimum"}
                          {p.due_day ? ` · due the ${ordinal(p.due_day)}` : ""}
                        </span>
                      </span>
                      <span style={{ fontSize: 15, fontWeight: 800, whiteSpace: "nowrap" }}>{fmt(Number(p.pay))}</span>
                    </div>
                  ))}
                  <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 6 }}>
                    A card that's gone up since its last statement gets enough to end at least $50 below that statement, after interest. The rest goes to the highest interest card first. Based on today's balances, before new spending.
                  </div>
                </div>
              )}
              </>)}
            </>
          ) : <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 8 }}>No target for this month.</div>}
          {(data.months || []).length > 1 && (
            <div style={{ marginTop: 14 }}>
              <div style={eyebrow}>Month by month, interest included</div>
              {data.months.map((m, i) => {
                const open = openMonth === m.month;
                // This month: what the Planner has for each card (paid and still to pay); later months: the plan.
                const thisMonth = i === 0 && (data.planner_payments || []).length
                  ? Object.fromEntries(data.planner_payments.map(p => [p.name, p])) : null;
                const names = Object.keys(m.cards || {});
                return (
                <div key={m.month} style={{ borderTop: "1px solid var(--subtle2)" }}>
                  <button type="button" onClick={() => setOpenMonth(open ? null : m.month)} aria-expanded={open}
                    style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "8px 0", width: "100%",
                             background: "transparent", border: "none", color: "inherit", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{monthName(m.month)}{m.target ? ` · ${m.target}%` : ""}</span>
                      <span style={{ display: "block", fontSize: 12, color: "var(--muted2)" }}>
                        {i === 0 ? "This month's interest is already in your balances" : `+ ${fmt(Number(m.interest_added))} interest`}
                        {" · "}ends at {Math.round(m.usage_after)}%
                      </span>
                    </span>
                    <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 800, whiteSpace: "nowrap" }}>
                      {m.target ? (Number(m.pay_off) > 0 ? `Pay ${fmt(Number(m.pay_off))} off` : "On track") : "No target"}
                      <span style={{ fontSize: 12, color: "var(--muted2)" }}>{open ? "▲" : "▼"}</span>
                    </span>
                  </button>
                  {open && names.length > 0 && (
                    <div style={{ background: "var(--subtle)", borderRadius: 8, padding: "4px 12px", marginBottom: 8 }}>
                      {names.map(name => {
                        const card = (data.cards || []).find(c => c.name === name);
                        const limit = card && card.limit ? Number(card.limit) : 0;
                        const after = Number(m.cards[name]);
                        const planned = thisMonth?.[name];
                        const pay = planned ? Number(planned.planned) : Number((m.pays || {})[name] || 0);
                        return (
                          <div key={name} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "7px 0", borderTop: "1px solid var(--subtle2)", fontSize: 13 }}>
                            <span style={{ minWidth: 0 }}>
                              <span style={{ display: "block", fontWeight: 600 }}>{name}</span>
                              <span style={{ display: "block", fontSize: 12, color: "var(--muted2)" }}>
                                ends at {fmt(after)}{limit ? ` · ${Math.round(after / limit * 100)}% of ${fmt(limit)}` : ""}
                              </span>
                            </span>
                            <span style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                              <span style={{ display: "block", fontWeight: 800 }}>{pay > 0 ? `Pay ${fmt(pay)}` : "Nothing"}</span>
                              {planned && <span style={{ display: "block", fontSize: 11, color: Number(planned.left) <= 0 ? "#059669" : "var(--muted2)" }}>
                                {Number(planned.left) <= 0 ? "Paid ✓" : `${fmt(Number(planned.left))} left`}
                              </span>}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                );
              })}
              <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 6 }}>
                Tap a month to see what each card gets. Glacier adds a month's interest to each card when the month starts. An estimate: new spending isn't counted.
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
