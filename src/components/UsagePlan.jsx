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
  const [stepStart, setStepStart] = useState("90");      // "90%, then 5% less a month"
  const [stepBy, setStepBy] = useState("5");
  const [filled, setFilled] = useState(null);           // the step Fill in used: carried on past the 6 months shown

  useEffect(() => { financialPlannerAPI.getUsagePlan().then(setData).catch(() => setErr("Couldn't load your card usage plan.")); }, []);
  if (!data) return err ? <div className="card" style={{ marginBottom: 12, fontSize: 13, color: "#dc2626" }}>{err}</div> : null;

  const months = nextMonths(6);
  const saved = Object.fromEntries(data.plan.map(p => [p.month, p.target]));
  function startEdit() { setDraft(Object.fromEntries(months.map(m => [m, saved[m] ?? ""]))); setFilled(null); setEdit(true); setErr(""); }
  const stepValue = (st, by, i) => Math.max(st - by * i, Math.min(st, 30));
  async function save() {
    const targets = {};
    months.forEach(m => { const v = draft[m] === "" ? 0 : Number(draft[m]); if (v !== (saved[m] ?? 0)) targets[m] = v; });
    if (filled) {
      // Later months already saved (past the 6 shown) carry on the same step, so an old
      // plan doesn't jump (e.g. 75% in May, then 60% in June from an earlier plan).
      Object.keys(saved).filter(m => m > months[months.length - 1]).sort().forEach(m => {
        const [y0, m0] = months[0].split("-").map(Number), [y1, m1] = m.split("-").map(Number);
        const v = stepValue(filled.s, filled.b, (y1 - y0) * 12 + (m1 - m0));
        if (v !== saved[m]) targets[m] = v;
      });
    }
    if (!Object.keys(targets).length) { setEdit(false); return; }
    setBusy(true);
    try { setData(await financialPlannerAPI.saveUsagePlan(targets)); setEdit(false); }
    catch (e) { setErr(e.message || "Couldn't save."); }
    finally { setBusy(false); }
  }

  const target = data.this_month_target;
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <div style={eyebrow}>Card usage plan</div>
        {!edit && <button className="btn-secondary" style={{ padding: "6px 12px", fontSize: 13 }} onClick={startEdit}>{data.plan.length ? "Adjust" : "Set targets"}</button>}
      </div>

      {edit ? (
        <>
          <div style={{ fontSize: 12, color: "var(--muted2)", margin: "6px 0 10px" }}>The highest share of your card limits to use by the end of each month. Leave a month blank for no target. Fill in also carries the same step through your later months.</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13, marginBottom: 12 }}>
            Start at
            <input className="input" type="number" min="1" max="100" inputMode="numeric" value={stepStart} onChange={e => setStepStart(e.target.value)}
              aria-label="This month's target %" style={{ width: 70 }} />
            % and lower by
            <input className="input" type="number" min="1" max="50" inputMode="numeric" value={stepBy} onChange={e => setStepBy(e.target.value)}
              aria-label="How much lower each month %" style={{ width: 60 }} />
            % a month
            <button type="button" className="btn-secondary" style={{ padding: "6px 12px", fontSize: 13 }}
              onClick={() => {
                const s = parseInt(stepStart, 10), b = parseInt(stepBy, 10);
                if (!(s >= 1 && s <= 100 && b >= 1 && b <= 50)) { setErr("Start between 1 and 100%, lower by 1 to 50%."); return; }
                setErr("");
                setDraft(Object.fromEntries(months.map((m, i) => [m, String(stepValue(s, b, i))])));
                setFilled({ s, b });
              }}>Fill in</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(100px, 1fr))", gap: 8 }}>
            {months.map(m => (
              <div key={m}>
                <label className="label" htmlFor={`usage-${m}`}>{monthName(m)}</label>
                <div style={{ position: "relative" }}>
                  <input id={`usage-${m}`} className="input" type="number" min="1" max="100" inputMode="numeric" value={draft[m]}
                    onChange={e => setDraft({ ...draft, [m]: e.target.value })} style={{ paddingRight: 26 }} />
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
                {monthName(p.month)}: {p.target ? `${p.target}%` : "paid off"}
              </span>
            ))}
          </div>
          {target ? (
            <>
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
            </>
          ) : <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 8 }}>No target for this month.</div>}
          {(data.months || []).length > 1 && (
            <div style={{ marginTop: 14 }}>
              <div style={eyebrow}>Month by month, interest included</div>
              {data.months.map((m, i) => (
                <div key={m.month} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 0", borderTop: "1px solid var(--subtle2)" }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{monthName(m.month)}{m.target ? ` · ${m.target}%` : ""}</span>
                    <span style={{ display: "block", fontSize: 12, color: "var(--muted2)" }}>
                      {i === 0 ? "This month's interest is already in your balances" : `+ ${fmt(Number(m.interest_added))} interest`}
                      {" · "}ends at {Math.round(m.usage_after)}%
                    </span>
                  </span>
                  <span style={{ fontSize: 15, fontWeight: 800, whiteSpace: "nowrap" }}>
                    {m.target ? (Number(m.pay_off) > 0 ? `Pay ${fmt(Number(m.pay_off))} off` : "On track") : "No target"}
                  </span>
                </div>
              ))}
              <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 6 }}>
                Glacier adds a month's interest to each card when the month starts. An estimate: new spending isn't counted.
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
