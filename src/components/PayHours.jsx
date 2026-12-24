import { useEffect, useState } from "react";
import Icon from "./Icon";
import IncomeReview from "./IncomeReview";
import { financialPlannerAPI } from "../utils/api";

// Hourly pay: type the hours for each week and see the paycheque they make.
// Planned = the usual pay, expected = from the hours, actual = what arrived on
// the statements. The user picks whether the Planner runs on planned or expected.

const day = iso => new Date(`${iso}T12:00:00`);
const short = iso => day(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const monthName = ym => day(`${ym}-01`).toLocaleDateString("en-US", { month: "short", year: "numeric" });
const num = v => parseFloat(v) || 0;
const isoMinus = (iso, days) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 86400000);

const input = {
  width: "100%", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8,
  padding: "10px 12px", color: "var(--text)", fontSize: 14, fontFamily: "inherit", boxSizing: "border-box",
};
const label = { display: "block", fontSize: 12, color: "var(--muted2)", fontWeight: 600, marginBottom: 5 };
const hint = { fontSize: 12, color: "var(--muted)", marginTop: 4 };
const GREEN = "#059669", RED = "#dc2626";

export default function PayHours({ fmt, showMsg, onChanged = () => {}, onOpenSetup }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [pick, setPick] = useState(null);
  const [month, setMonth] = useState(null);        // the past month whose deposits are open

  useEffect(() => {
    let live = true;
    financialPlannerAPI.getPayHours()
      .then(d => { if (live) setData(d); })
      .catch(() => { if (live) setError("Couldn't load your hours. Try again in a moment."); });
    return () => { live = false; };
  }, []);

  if (error) return <div className="card" style={{ color: RED, fontSize: 13 }}>{error}</div>;
  if (!data) return <div className="card" style={{ color: "var(--muted)", fontSize: 13 }}>Loading your hours...</div>;
  // A deposit was corrected: the actual figures (and maybe the usual pay) changed.
  const corrected = () => {
    onChanged();
    financialPlannerAPI.getPayHours().then(setData).catch(() => {});
  };
  function months() {
    return <>
      <Months months={data.months} items={data.items} fmt={fmt} open={month} onOpen={m => setMonth(o => (o === m ? null : m))} />
      {month && <div style={{ marginTop: 14 }}><IncomeReview hours={data} fmt={fmt} month={month} onChanged={corrected} /></div>}
    </>;
  }

  if (!data.items.length) {
    return <>
      <div className="card" style={{ fontSize: 14, marginBottom: 14 }}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>Add your pay first</div>
        <div style={{ color: "var(--muted2)", marginBottom: 12 }}>
          Add an income that's paid weekly or every 2 weeks. Then you can type your hours here.
        </div>
        <button className="btn-primary" onClick={onOpenSetup}>Open Set up</button>
      </div>
      {months()}
    </>;
  }

  const item = data.items.find(i => i.id === pick) || data.items.find(i => i.setup) || data.items[0];

  async function save(body, message) {
    try {
      setData(await financialPlannerAPI.savePayHours({ item: item.id, ...body }));
      showMsg(message);
      onChanged();
      return true;
    } catch (err) {
      showMsg(err.message || "Couldn't save");
      return false;
    }
  }

  return (
    <>
      {data.items.length > 1 && (
        <div style={{ marginBottom: 12 }}>
          <label style={label} htmlFor="pay-income">Income</label>
          <select id="pay-income" style={input} value={item.id} onChange={e => setPick(Number(e.target.value))}>
            {data.items.map(i => <option key={i.id} value={i.id}>{i.label}</option>)}
          </select>
        </div>
      )}
      <PayItem key={item.id} item={item} next={data.next_month} fmt={fmt} save={save} />
      {months()}
    </>
  );
}

function PayItem({ item, next, fmt, save }) {
  const [editing, setEditing] = useState(!item.setup);
  const [draft, setDraft] = useState({});          // week start -> what's typed
  const [saving, setSaving] = useState(false);
  const [totals, setTotals] = useState({});        // payday -> the total as typed
  const [showPast, setShowPast] = useState(false);
  const [byWeek, setByWeek] = useState(false);     // every 2 weeks: one total per paycheque unless they ask for weeks
  const setup = item.setup;

  if (!setup || editing) {
    return <Setup item={item} save={save} onDone={() => setEditing(false)} onCancel={setup ? () => setEditing(false) : null} />;
  }

  const hoursOf = w => (w.start in draft ? draft[w.start] : w.hours === null ? "" : String(num(w.hours)));
  // The same sum as the server's: a week left blank counts at the usual pay.
  const payOf = p => p.weeks.reduce((sum, w) => {
    const h = hoursOf(w);
    if (h === "") return sum + num(item.usual) / p.weeks.length;
    const over = setup.overtime_after ? Math.max(num(h) - num(setup.overtime_after), 0) : 0;
    return sum + (num(h) - over + over * 1.5) * num(setup.net_per_hour);
  }, 0);
  // One total for the paycheque, as on a pay stub: shared evenly over its weeks.
  const totalOf = p => {
    const typed = p.weeks.map(hoursOf);
    return typed.every(h => h === "") ? "" : String(Math.round(typed.reduce((s, h) => s + num(h), 0) * 100) / 100);
  };
  const setTotal = (p, v) => {
    setTotals(t => ({ ...t, [p.payday]: v }));
    const each = Math.round((num(v) / p.weeks.length) * 100) / 100;
    setDraft(d => ({ ...d, ...Object.fromEntries(p.weeks.map((w, i) => [w.start, v === "" ? ""
      : String(i < p.weeks.length - 1 ? each : Math.round((num(v) - each * (p.weeks.length - 1)) * 100) / 100)])) }));
  };
  const dirty = Object.keys(draft).length > 0;
  const upcoming = item.pays.filter(p => !p.past), past = item.pays.filter(p => p.past);
  const expected = setup.source === "expected";
  const left = num(next.left);

  async function saveHours() {
    setSaving(true);
    if (await save({ weeks: draft }, expected ? "Hours saved. Your plan is updated" : "Hours saved")) { setDraft({}); setTotals({}); }
    setSaving(false);
  }

  const payCard = p => {
    const typed = p.weeks.some(w => hoursOf(w) !== "");
    // Hours for only one of the weeks: a total would hide that, so show the weeks.
    const some = p.weeks.filter(w => hoursOf(w) !== "").length;
    const weekly = byWeek || p.weeks.length === 1 || (some > 0 && some < p.weeks.length);
    const shifts = p.weeks.every(w => w.my_day_hours !== null)
      ? Math.round(p.weeks.reduce((s, w) => s + w.my_day_hours, 0) * 100) / 100 : 0;
    const amount = payOf(p), diff = amount - num(p.planned);
    return (
      <div key={p.payday} className="card" style={{ marginBottom: 10, padding: "14px 16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>Payday {short(p.payday)}</div>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{fmt(typed ? amount : num(p.planned))}</div>
        </div>
        <div style={{ fontSize: 12, color: "var(--muted)", textAlign: "right", marginBottom: 8 }}>
          {!typed ? "Usual pay" : Math.abs(diff) < 1 ? "Same as your usual pay"
            : <span style={{ color: diff > 0 ? GREEN : RED, fontWeight: 600 }}>{fmt(Math.abs(diff))} {diff > 0 ? "more" : "less"} than usual</span>}
          {p.actual !== null && <> · <b style={{ color: "var(--text)" }}>{fmt(num(p.actual))} received</b></>}
        </div>
        {!weekly && (
          <div>
            <label style={label} htmlFor={`t-${p.payday}`}>Total hours, {short(p.weeks[0].start)} to {short(p.weeks[p.weeks.length - 1].end)}</label>
            <input id={`t-${p.payday}`} style={input} type="number" inputMode="decimal" min={0} max={120 * p.weeks.length} step="0.25"
              placeholder="Hours on this paycheque" value={totals[p.payday] ?? totalOf(p)} onChange={e => setTotal(p, e.target.value)} />
            {shifts > 0 && num(totalOf(p)) !== shifts && (
              <button className="btn-ghost" style={{ padding: "4px 0", fontSize: 12, marginTop: 2 }} onClick={() => setTotal(p, String(shifts))}>
                Use {shifts} from My day
              </button>
            )}
            {p.weeks.some(w => w.away) && <div style={hint}>You have a trip then. Type the hours you'll really work.</div>}
          </div>
        )}
        {weekly && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
          {p.weeks.map(w => (
            <div key={w.start}>
              <label style={label} htmlFor={`h-${w.start}`}>{short(w.start)} to {short(w.end)}</label>
              <input id={`h-${w.start}`} style={input} type="number" inputMode="decimal" min={0} max={120} step="0.25"
                placeholder="Hours" value={hoursOf(w)}
                onChange={e => { const v = e.target.value; setTotals({}); setDraft(d => ({ ...d, [w.start]: v })); }} />
              {w.my_day_hours !== null && w.my_day_hours > 0 && num(hoursOf(w)) !== w.my_day_hours && (
                <button className="btn-ghost" style={{ padding: "4px 0", fontSize: 12, marginTop: 2 }}
                  onClick={() => setDraft(d => ({ ...d, [w.start]: String(w.my_day_hours) }))}>
                  Use {w.my_day_hours} from My day
                </button>
              )}
              {w.away && <div style={hint}>You have a trip then. Type the hours you'll really work.</div>}
            </div>
          ))}
        </div>}
      </div>
    );
  };

  return (
    <>
      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Plan my month with</div>
        <div role="group" aria-label="Plan my month with" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {[["planned", "Planned", "Your usual pay"], ["expected", "Expected", "From your hours"]].map(([id, name, sub]) => {
            const on = setup.source === id;
            return (
              <button key={id} aria-pressed={on} disabled={saving}
                onClick={() => !on && save({ source: id }, id === "expected" ? "The Planner now uses your hours" : "The Planner now uses your usual pay")}
                style={{ textAlign: "left", padding: "10px 12px", borderRadius: 10, cursor: "pointer", fontFamily: "inherit",
                  background: on ? "var(--accent)" : "var(--card)", color: on ? "var(--accent-ink)" : "var(--text)",
                  border: `1px solid ${on ? "var(--accent)" : "var(--border)"}` }}>
                <span style={{ display: "block", fontWeight: 700, fontSize: 14 }}>{name}</span>
                <span style={{ display: "block", fontSize: 12, opacity: 0.85 }}>{sub}</span>
              </button>
            );
          })}
        </div>
        <div style={{ ...hint, marginTop: 10, display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span>{fmt(num(setup.net_per_hour))} take-home an hour{setup.overtime_after ? `, 1.5x after ${num(setup.overtime_after)} hours a week` : ""}</span>
          <button className="btn-ghost" style={{ padding: "4px 0", fontSize: 12, display: "inline-flex", gap: 4, alignItems: "center" }} onClick={() => setEditing(true)}>
            <Icon name="pencil" size={12} /> Change
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 13, color: "var(--muted2)" }}>{monthName(next.month)}, on your {expected ? "expected" : "planned"} pay</div>
        <div style={{ fontSize: 22, fontWeight: 800, marginTop: 2, color: left < 0 ? RED : GREEN }}>
          {left < 0 ? `Short by ${fmt(-left)}` : `${fmt(left)} left over`}
        </div>
        <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 2 }}>
          {fmt(num(next.income))} in, {fmt(num(next.payments))} to pay{num(next.extra) > 0 ? `, ${fmt(num(next.extra))} extra to ${next.extra_to}` : ""}.
          {left < 0 && ` About ${Math.ceil(-left / num(setup.net_per_hour))} more hours would cover it.`}
        </div>
        {dirty && expected && <div style={hint}>Save your hours to update this.</div>}
      </div>

      {item.frequency === "biweekly" && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>
            {byWeek ? "Hours for each week" : setup.overtime_after
              ? "One total for both weeks, split evenly. If one week has overtime, enter each week."
              : "One total for both weeks, as on your pay stub"}
          </span>
          <button className="btn-ghost" style={{ padding: "4px 0", fontSize: 12 }} onClick={() => setByWeek(b => !b)}>
            {byWeek ? "Enter one total" : "Enter each week"}
          </button>
        </div>
      )}
      {upcoming.map(payCard)}
      {past.length > 0 && (
        <button className="btn-ghost" aria-expanded={showPast} style={{ padding: "6px 0", fontSize: 13, marginBottom: 8 }} onClick={() => setShowPast(s => !s)}>
          {showPast ? "Hide past paycheques" : "Show past paycheques"}
        </button>
      )}
      {showPast && past.map(payCard)}
      {dirty && (
        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <button className="btn-primary" style={{ flex: 1 }} onClick={saveHours} disabled={saving}>{saving ? "Saving..." : "Save hours"}</button>
          <button className="btn-secondary" onClick={() => { setDraft({}); setTotals({}); }} disabled={saving}>Cancel</button>
        </div>
      )}
    </>
  );
}

function Setup({ item, save, onDone, onCancel }) {
  const s = item.setup;
  const next = item.pays.find(p => !p.past) || item.pays[item.pays.length - 1];
  const [rate, setRate] = useState(s ? String(num(s.net_per_hour)) : "");
  const [slip, setSlip] = useState({ hours: "", amount: "" });
  const [lastDay, setLastDay] = useState(next ? isoMinus(next.payday, s ? s.pay_delay_days : 0) : "");
  const [overtime, setOvertime] = useState(s?.overtime_after ? String(num(s.overtime_after)) : "");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  function fromSlip(change) {
    const n = { ...slip, ...change };
    setSlip(n);
    if (num(n.hours) > 0 && num(n.amount) > 0) setRate((num(n.amount) / num(n.hours)).toFixed(4).replace(/\.?0+$/, ""));
  }

  async function submit() {
    const delay = next && lastDay ? daysBetween(lastDay, next.payday) : 0;
    if (num(rate) < 1) { setProblem("Type your take-home pay per hour, or the hours and amount from a recent paycheque."); return; }
    if (delay < 0 || delay > 31) { setProblem("The last day worked should be on or up to 31 days before the payday."); return; }
    setProblem("");
    setSaving(true);
    const ok = await save({ setup: { net_per_hour: rate, pay_delay_days: delay, overtime_after: overtime } }, "Saved");
    setSaving(false);
    if (ok) onDone();
  }

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>{s ? "Change how your pay is worked out" : `Plan ${item.label} from your hours`}</div>
      <div style={{ fontSize: 13, color: "var(--muted2)", marginBottom: 14 }}>
        Take the hours and the amount deposited from a recent paycheque. Amounts are in CAD.
      </div>
      <div className="form-grid-2">
        <div className="form-group">
          <label style={label} htmlFor="slip-hours">Hours on that paycheque</label>
          <input id="slip-hours" style={input} type="number" inputMode="decimal" min={0} value={slip.hours} onChange={e => fromSlip({ hours: e.target.value })} />
        </div>
        <div className="form-group">
          <label style={label} htmlFor="slip-amount">Amount deposited</label>
          <input id="slip-amount" style={input} type="number" inputMode="decimal" min={0} value={slip.amount} onChange={e => fromSlip({ amount: e.target.value })} />
        </div>
        <div className="form-group">
          <label style={label} htmlFor="pay-rate">Take-home per hour</label>
          <input id="pay-rate" style={input} type="number" inputMode="decimal" min={0} value={rate} onChange={e => setRate(e.target.value)} />
          <div style={hint}>After tax. Filled in from the two boxes above, or type it.</div>
        </div>
        <div className="form-group">
          <label style={label} htmlFor="pay-ot">Overtime after (hours a week, optional)</label>
          <input id="pay-ot" style={input} type="number" inputMode="decimal" min={0} value={overtime} onChange={e => setOvertime(e.target.value)} />
          <div style={hint}>Hours above this count at 1.5x.</div>
        </div>
        {next && (
          <div className="form-group">
            <label style={label} htmlFor="pay-last">Last day worked that the {short(next.payday)} pay covers</label>
            <input id="pay-last" style={input} type="date" max={next.payday} value={lastDay} onChange={e => setLastDay(e.target.value)} />
            <div style={hint}>Many jobs pay a week or so after the period ends.</div>
          </div>
        )}
      </div>
      {problem && <div role="alert" style={{ color: RED, fontSize: 13, marginBottom: 10 }}>{problem}</div>}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn-primary" style={{ flex: 1 }} onClick={submit} disabled={saving}>{saving ? "Saving..." : "Save"}</button>
        {onCancel && <button className="btn-secondary" onClick={onCancel}>Cancel</button>}
      </div>
    </div>
  );
}

// Every income source, month by month. Bold = the figure that counts for that month.
function Months({ months, items, fmt, open, onOpen }) {
  const source = items.some(i => i.setup?.source === "expected") ? "expected" : "planned";
  const cell = { padding: "10px 6px", textAlign: "right", fontSize: 13, whiteSpace: "nowrap" };
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div style={{ fontWeight: 700, fontSize: 14 }}>Income by month</div>
      <div style={{ fontSize: 12, color: "var(--muted)", margin: "2px 0 8px" }}>
        All your income. Actual comes from your uploaded statements. Tap an actual amount to check its deposits.
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ color: "var(--muted2)" }}>
              <th scope="col" style={{ ...cell, textAlign: "left", fontWeight: 600 }}>Month</th>
              {["Planned", "Expected", "Actual"].map(h => <th key={h} scope="col" style={{ ...cell, fontWeight: 600 }}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {months.map(m => {
              const used = m.when === "past" ? (m.actual !== null ? "actual" : null)
                : source === "expected" && m.expected !== null ? "expected" : "planned";
              return (
                <tr key={m.month} style={{ borderTop: "1px solid var(--subtle2)" }}>
                  <th scope="row" style={{ ...cell, textAlign: "left", fontWeight: 600 }}>{monthName(m.month)}</th>
                  {["planned", "expected", "actual"].map(k => (
                    <td key={k} style={{ ...cell, fontWeight: used === k ? 800 : 400, color: used === k ? "var(--text)" : "var(--muted2)" }}>
                      {m[k] === null ? "–" : k !== "actual" ? fmt(num(m[k])) : (
                        <button onClick={() => onOpen(m.month)} aria-expanded={open === m.month} aria-label={`Check ${monthName(m.month)} deposits`}
                          style={{ background: "none", border: "none", padding: "4px 0", font: "inherit", color: "var(--accent-text)", cursor: "pointer", textDecoration: "underline" }}>
                          {fmt(num(m[k]))}
                        </button>
                      )}
                      {k === "actual" && m[k] !== null && m.partial && <div style={{ fontSize: 11, fontWeight: 400, color: "var(--muted)" }}>so far</div>}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
