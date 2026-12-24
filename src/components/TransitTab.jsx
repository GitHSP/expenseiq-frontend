import { useCallback, useEffect, useRef, useState } from "react";
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { transitAPI } from "../utils/api";
import Icon from "./Icon";

// Analytics → Transit: PRESTO trips, read from screenshots of the card's activity.
// Trips are detail only: expenses already count the card's top-ups.

const TOOLTIP_STYLE = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 };
const BATCH = 4;                                     // screenshots per request, as on the server
const n = v => parseFloat(v) || 0;
const muted = { fontSize: 12, color: "var(--muted)", lineHeight: 1.45 };
const day = (iso, o = { weekday: "short", month: "short", day: "numeric" }) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", o);
const short = iso => day(iso, { month: "short", day: "numeric" });
const month = ym => day(`${ym}-01`, { month: "long", year: "numeric" });
const clock = t => { const [h, m] = t.split(":"); return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`; };
const count = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
const AGENCY = { ttc: "TTC", go: "GO", other: "Other" };
const what = r => (r.kind === "load" ? "Money loaded" : `${AGENCY[r.agency]}${r.kind === "tap_on" ? " tap on" : r.kind === "tap_off" ? " tap off" : ""}`);
const field = { background: "var(--card)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 10px", fontSize: 16, fontFamily: "inherit" };

function Figure({ label, value, sub }) {
  return (
    <div style={{ flex: "1 1 120px", minWidth: 0 }}>
      <div style={muted}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>{value}</div>
      {sub && <div style={{ ...muted, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function Trip({ r, fmt, children }) {
  const free = r.kind === "ride" && n(r.amount) === 0;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderTop: "1px solid var(--border)", fontSize: 13, opacity: r.already ? 0.55 : 1 }}>
      <span style={{ width: 68, flexShrink: 0, color: "var(--muted)" }}>{clock(r.time)}</span>
      <span style={{ flex: 1, minWidth: 0 }}>{what(r)}<span style={{ ...muted, display: "block", overflowWrap: "anywhere" }}>{r.place}{r.already ? " · already saved" : ""}</span></span>
      <span style={{ fontWeight: 600, whiteSpace: "nowrap", color: free ? "var(--pos-text)" : "var(--text)" }}>
        {free ? "Free" : r.kind === "tap_off" && !n(r.amount) ? "" : n(r.amount) < 0 ? `+${fmt(-n(r.amount))}` : fmt(n(r.amount))}
      </span>
      {children}
    </div>
  );
}

// What the screenshots showed, to check before anything is saved.
export function TransitCheck({ days, fmt, busy, err, onDate, onSave, onCancel }) {
  const fresh = days.reduce((s, d) => s + d.rows.filter(r => !r.already).length, 0);
  const missing = days.some(d => !d.date);
  const doubtful = days.filter(d => d.check).length;
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="card-title">Check these trips</div>
      <div style={{ ...muted, margin: "2px 0 12px" }}>
        {days.length === 0 ? "No trips were found. Use screenshots of the Activity tab in the PRESTO app."
          : `${count(fresh, "new line")} found. Nothing is saved yet.${doubtful ? " The highlighted ones had no date showing, so please set it." : ""}`}
      </div>
      {days.map((d, i) => (
        <div key={i} style={{ marginBottom: 12, ...(d.check ? { padding: "10px 12px", borderRadius: 10, background: "var(--warn-bg)", border: "1px solid var(--warn-border)" } : {}) }}>
          {d.check ? (
            <label style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
              {d.date ? "Is this the right day?" : "Which day was this?"}
              <input type="date" value={d.date || ""} onChange={e => onDate(i, e.target.value)} style={field} />
            </label>
          ) : <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>{day(d.date)}</div>}
          {d.rows.map((r, k) => <Trip key={k} r={r} fmt={fmt} />)}
        </div>
      ))}
      {err && <div role="alert" style={{ fontSize: 13, color: "var(--neg-text)", marginBottom: 8 }}>{err}</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {fresh > 0 && <button className="btn-primary" disabled={busy || missing} onClick={onSave}>
          {busy ? "Saving..." : missing ? "Set the missing dates first" : `Save ${count(fresh, "line")}`}</button>}
        <button className="btn-secondary" disabled={busy} onClick={onCancel}>{fresh > 0 ? "Cancel" : "Close"}</button>
      </div>
    </div>
  );
}

function Limit({ l, fmt, last }) {
  const done = l.left === 0;
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
        <div className="card-title">Free TTC rides</div>
        <div style={{ fontSize: 14, fontWeight: 700 }}>{l.paid} of {l.trips} paid trips</div>
      </div>
      <div role="progressbar" aria-label="Paid TTC trips" aria-valuenow={Math.min(l.paid, l.trips)} aria-valuemin={0} aria-valuemax={l.trips}
        style={{ height: 8, borderRadius: 4, background: "var(--subtle2)", overflow: "hidden", margin: "10px 0" }}>
        <div style={{ width: `${Math.min(100, (l.paid / l.trips) * 100)}%`, height: "100%", background: done ? "var(--pos-text)" : "var(--accent)" }} />
      </div>
      <div style={{ fontSize: 13, lineHeight: 1.5 }}>
        {done ? "You've reached the limit: TTC trips are free for the rest of that month, on the same card."
          : l.expected === null ? `${count(l.left, "more paid trip")} and TTC rides would be free for the rest of the month.`
          : l.reached_on ? `${count(l.left, "more paid trip")} to go. At this pace TTC rides become free around ${short(l.reached_on)}.`
          : `${count(l.left, "more paid trip")} to go. At this pace you'd end the month near ${l.expected}, so you'd miss it.`}
      </div>
      <div style={{ ...muted, marginTop: 6 }}>The limit is about {fmt(n(l.cost))} a month. Free transfers and GO trips don't count toward it. Trips up to {short(last)}.</div>
    </div>
  );
}

const PAID = { load: "PRESTO top-up", pass: "Monthly pass", fare: "Fare", refund: "Refund" };

// What the uploaded statements show was paid: found again each time, nothing to add by hand.
function Statements({ s, month: ym, fmt }) {
  const chart = s.by_month.map(m => ({ name: day(`${m.month}-01`, { month: "short" }), Paid: n(m.total) }));
  const parts = [["loads", "top-ups"], ["passes", "monthly pass"], ["fares", "fares"]].filter(([k]) => n(s[k]) > 0).map(([k, l]) => `${fmt(n(s[k]))} ${l}`);
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="card-title">Paid for transit, from your statements</div>
      {s.charges.length ? <>
        <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{fmt(n(s.total))}</div>
        <div style={muted}>{month(ym)}{parts.length > 0 && `: ${parts.join(", ")}`}</div>
      </> : <div style={{ fontSize: 14, marginTop: 6 }}>Nothing on your statements for {month(ym)} yet.</div>}
      {n(s.not_counted) > 0 && (
        <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: 10, fontSize: 13, lineHeight: 1.45, background: "var(--warn-bg)", border: "1px solid var(--warn-border)" }}>
          {fmt(n(s.not_counted))} of this isn't in your expenses. Open Accounts → Review to count it.
        </div>
      )}
      <div style={{ marginTop: 8 }}>
        {s.charges.map(c => (
          <div key={c.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "7px 0", borderTop: "1px solid var(--border)", fontSize: 13 }}>
            <span>{PAID[c.what]}<span style={{ ...muted, display: "block" }}>{day(c.date)}, {c.account}{c.counted ? "" : " · not in your expenses"}</span></span>
            <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{n(c.amount) < 0 ? `+${fmt(-n(c.amount))}` : fmt(n(c.amount))}</span>
          </div>
        ))}
      </div>
      {chart.length > 1 && <>
        <div style={{ ...muted, fontWeight: 600, margin: "14px 0 6px" }}>Each month</div>
        <ResponsiveContainer width="100%" height={150}>
          <BarChart data={chart}>
            <XAxis dataKey="name" interval={0} tick={{ fill: "var(--faint2)", fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: "var(--faint2)", fontSize: 10 }} axisLine={false} tickLine={false} width={52} tickFormatter={v => fmt(v).replace(/\.\d+$/, "")} />
            <Tooltip formatter={v => fmt(v)} contentStyle={TOOLTIP_STYLE} />
            <Bar dataKey="Paid" fill="#0070f3" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </>}
      <div style={{ ...muted, marginTop: 8 }}>
        {s.up_to && `Your latest statement with a transit charge ends ${short(s.up_to)}. `}
        {n(s.not_on_statement) > 0 && `${fmt(n(s.not_on_statement))} you loaded isn't on a statement yet.`}
      </div>
    </div>
  );
}

export function TransitView({ data, fmt, onMonth = () => {}, onDelete = () => {} }) {
  const [open, setOpen] = useState(null);
  const { ttc, go, limit, ttc_only: only } = data;
  const chart = [...data.by_day].reverse().map(d => ({ name: short(d.date), TTC: n(d.ttc), GO: n(d.go), Other: n(d.other) }));
  const less = only ? n(data.spent) - n(only.cost) : 0;
  return (
    <>
      {data.months.length > 1 && (
        <select aria-label="Month" value={data.month} onChange={e => onMonth(e.target.value)} style={{ ...field, marginBottom: 14 }}>
          {data.months.map(m => <option key={m} value={m}>{month(m)}</option>)}
        </select>
      )}
      {data.statements && <Statements s={data.statements} month={data.month} fmt={fmt} />}
      {data.by_day.length === 0 ? (
        <div className="card" style={{ ...muted, fontSize: 13, marginBottom: 16 }}>
          Statements don't show the station, the time or free transfers. Add PRESTO screenshots for {month(data.month)} to see your trips and the free TTC ride limit.
        </div>
      ) : <>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-title" style={{ marginBottom: 10 }}>Your trips in {month(data.month)}</div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <Figure label="Spent on trips" value={fmt(n(data.spent))} sub={data.per_day && `${fmt(n(data.per_day))} per travel day`} />
          <Figure label="TTC" value={fmt(n(ttc.spent))} sub={`${ttc.paid} paid, ${ttc.free} free`} />
          <Figure label="GO train" value={fmt(n(go.spent))} sub={`${count(go.rides, "ride")}${go.minutes !== null ? `, about ${go.minutes} min each` : ""}`} />
          {n(data.other_spent) > 0 && <Figure label="Other" value={fmt(n(data.other_spent))} />}
        </div>
        <div style={{ ...muted, marginTop: 12 }}>
          {n(data.loaded) > 0 && `You loaded ${fmt(n(data.loaded))} onto the card. `}
          Your expenses count the money you load, not each trip, so nothing is counted twice.
        </div>
      </div>

      {limit && <Limit l={limit} fmt={fmt} last={data.last_trip} />}

      {only && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-title">If every trip was on the TTC</div>
          <div style={{ fontSize: 14, lineHeight: 1.5, marginTop: 6 }}>
            {less > 0.005 ? <>About <b>{fmt(n(only.cost))}</b> instead of {fmt(n(data.spent))}: {fmt(less)} less, but {count(go.rides, "slower trip")}.</>
              : <>About <b>{fmt(n(only.cost))}</b>, so GO cost you nothing extra.</>}
          </div>
          <div style={{ ...muted, marginTop: 4 }}>An estimate: each GO ride counted as one paid TTC trip.</div>
        </div>
      )}

      {data.missed.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-title">Just missed a free transfer</div>
          <div style={{ ...muted, margin: "2px 0 8px" }}>
            {fmt(n(data.missed_total))} paid on trips that came a little too late. It's free within about 3 hours of tapping onto GO, or 2 hours of a paid TTC tap.
          </div>
          {data.missed.map(m => (
            <div key={m.date + m.time} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "7px 0", borderTop: "1px solid var(--border)", fontSize: 13 }}>
              <span>{day(m.date)}, {clock(m.time)}<span style={{ ...muted, display: "block" }}>{count(m.minutes_late, "minute")} late, after {m.from === "go" ? "GO" : "the TTC"}</span></span>
              <span style={{ fontWeight: 600 }}>{fmt(n(m.amount))}</span>
            </div>
          ))}
        </div>
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-title" style={{ marginBottom: 12 }}>Day by day</div>
        <ResponsiveContainer width="100%" height={190}>
          <BarChart data={chart}>
            <XAxis dataKey="name" tick={{ fill: "var(--faint2)", fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: "var(--faint2)", fontSize: 10 }} axisLine={false} tickLine={false} width={48} tickFormatter={v => fmt(v).replace(/\.\d+$/, "")} />
            <Tooltip formatter={v => fmt(v)} contentStyle={TOOLTIP_STYLE} />
            <Legend itemSorter={null} wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="TTC" stackId="a" fill="#0070f3" stroke="var(--card)" isAnimationActive={false} />
            <Bar dataKey="GO" stackId="a" fill="#059669" stroke="var(--card)" isAnimationActive={false} />
            {n(data.other_spent) > 0 && <Bar dataKey="Other" stackId="a" fill="#d97706" stroke="var(--card)" isAnimationActive={false} />}
          </BarChart>
        </ResponsiveContainer>
        <div style={{ marginTop: 10 }}>
          {data.by_day.map(d => (
            <div key={d.date} style={{ borderTop: "1px solid var(--border)" }}>
              <button aria-expanded={open === d.date} onClick={() => setOpen(open === d.date ? null : d.date)}
                style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "10px 0", background: "none", border: "none", color: "var(--text)", fontFamily: "inherit", fontSize: 14, cursor: "pointer", textAlign: "left" }}>
                <span style={{ flex: 1 }}>{day(d.date)}</span>
                <b>{fmt(n(d.spent))}</b>
                <Icon name={open === d.date ? "chevron-up" : "chevron-down"} size={14} color="var(--muted)" />
              </button>
              {open === d.date && <div style={{ paddingBottom: 8 }}>{d.taps.map(r => (
                <Trip key={r.id} r={r} fmt={fmt}>
                  <button className="btn-ghost" aria-label={`Delete the ${clock(r.time)} trip`} style={{ padding: 8, color: "var(--muted)" }} onClick={() => onDelete(r)}>
                    <Icon name="trash" size={14} />
                  </button>
                </Trip>))}</div>}
            </div>
          ))}
        </div>
      </div>
      </>}
    </>
  );
}

// A trip the screenshots missed.
function AddTrip({ busy, onAdd, onClose }) {
  const [f, setF] = useState({ date: "", time: "", type: "ttc", amount: "3.30" });
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }));
  return (
    <form className="card" style={{ marginBottom: 16 }} onSubmit={e => {
      e.preventDefault();
      onAdd({ date: f.date, time: f.time, agency: f.type, kind: f.type === "go" ? "tap_on" : "ride", amount: f.amount || "0", place: "Added by you" });
    }}>
      <div className="card-title" style={{ marginBottom: 10 }}>Add a trip</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input aria-label="Date" type="date" required value={f.date} onChange={set("date")} style={field} />
        <input aria-label="Time" type="time" required value={f.time} onChange={set("time")} style={field} />
        <select aria-label="Transit" value={f.type} style={field}
          onChange={e => setF(p => ({ ...p, type: e.target.value, amount: e.target.value === "go" ? "3.70" : "3.30" }))}>
          <option value="ttc">TTC</option><option value="go">GO</option>
        </select>
        <input aria-label="Fare (0 if free)" type="number" min="0" max="99" step="0.01" inputMode="decimal" required value={f.amount} onChange={set("amount")} style={{ ...field, width: 90 }} />
      </div>
      <div style={{ ...muted, margin: "6px 0 10px" }}>Fare: type 0 for a free transfer.</div>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn-primary" disabled={busy}>Add trip</button>
        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

export default function TransitTab({ fmt }) {
  const [data, setData] = useState(null);
  const [days, setDays] = useState(null);            // the trips being checked
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const pick = useRef(null);

  const load = useCallback(m => transitAPI.month(m).then(setData).catch(() => setErr("Couldn't load your trips. Try again in a minute.")), []);
  useEffect(() => { load(); }, [load]);

  async function read(list) {
    const files = Array.from(list || []);
    if (!files.length) return;
    setErr(""); setNote(""); setAdding(false);
    try {
      const shots = [];
      for (let i = 0; i < files.length; i += BATCH) {
        setProgress(`Reading ${i + 1} to ${Math.min(i + BATCH, files.length)} of ${files.length}...`);
        shots.push(...(await transitAPI.read(files.slice(i, i + BATCH))).shots);
      }
      setDays((await transitAPI.arrange(shots)).days);
    } catch (e) { setErr(e.message || "Couldn't read those screenshots."); } finally { setProgress(""); }
  }

  async function run(work) {
    setBusy(true); setErr("");
    try { await work(); } catch (e) { setErr(e.message || "Something went wrong. Try again."); } finally { setBusy(false); }
  }
  const saved = (k, first) => { setNote(k ? `Saved ${count(k, "new line")}.` : "Those were already saved."); return load(first); };
  const save = () => run(async () => {
    const rows = days.flatMap(d => d.rows.filter(r => !r.already).map(r => ({ ...r, date: d.date })));
    const r = await transitAPI.save(rows);
    setDays(null);
    await saved(r.saved);
  });

  if (days) {
    return <TransitCheck days={days} fmt={fmt} busy={busy} err={err} onSave={save} onCancel={() => { setDays(null); setErr(""); }}
      onDate={(i, v) => setDays(p => p.map((d, k) => (k === i ? { ...d, date: v } : d)))} />;
  }
  return (
    <>
      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ ...muted, fontSize: 13, marginBottom: 10 }}>
          In the PRESTO app, open your card's Activity and take screenshots as you scroll. Let each one repeat two or three trips from the one before, so every date can be worked out.
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn-primary" disabled={!!progress} onClick={() => pick.current?.click()}>{progress || "Add screenshots"}</button>
          <button className="btn-secondary" disabled={!!progress} onClick={() => setAdding(a => !a)}>Add a trip</button>
        </div>
        <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={e => { read(e.target.files); e.target.value = ""; }} />
        <div style={{ ...muted, marginTop: 8 }}>Read by the same AI as Aurora, using a little of your credits. The pictures aren't saved.</div>
        {note && <div role="status" style={{ fontSize: 13, color: "var(--pos-text)", marginTop: 8 }}>{note}</div>}
        {err && <div role="alert" style={{ fontSize: 13, color: "var(--neg-text)", marginTop: 8 }}>{err}</div>}
      </div>
      {adding && <AddTrip busy={busy} onClose={() => setAdding(false)}
        onAdd={row => run(async () => { const r = await transitAPI.save([row]); setAdding(false); await saved(r.saved, row.date.slice(0, 7)); })} />}
      {!data ? !err && <div className="card" style={{ color: "var(--muted)", fontSize: 14 }}>Loading your trips...</div>
        : (data.by_day.length > 0 || data.statements) && <TransitView data={data} fmt={fmt} onMonth={load}
          onDelete={r => window.confirm(`Delete the ${clock(r.time)} trip?`) && run(async () => { await transitAPI.remove(r.id); await load(data.month); })} />}
    </>
  );
}
