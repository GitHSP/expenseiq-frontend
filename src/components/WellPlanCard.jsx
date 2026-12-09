import { useCallback, useState } from "react";
import Icon from "./Icon";
import { wellAPI } from "../utils/api";

// My day: the private 8-week plan. A daily checklist, gym and practice for the
// week, the phase you're in, a short check-in each Sunday with its trend, and a
// review at the end. Hidden unless the page "wellness" is allowed.

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const label = { fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" };
const nice = iso => new Date(iso + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

function nextMonday() {
  const d = new Date();
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
  return d.toISOString().slice(0, 10);
}

function Check({ on, onClick, title, hint, busy }) {
  return (
    <button onClick={onClick} disabled={busy} aria-pressed={on}
      style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "9px 0", background: "none", border: "none",
               borderBottom: "1px solid var(--border)", cursor: "pointer", textAlign: "left", fontFamily: "inherit", color: "var(--text)" }}>
      <span style={{ width: 22, height: 22, borderRadius: 7, flexShrink: 0, display: "grid", placeItems: "center",
                     border: `1.5px solid ${on ? "var(--pos-text)" : "var(--border)"}`, background: on ? "var(--pos-text)" : "transparent" }}>
        {on && <Icon name="check" size={13} color="var(--bg, #fff)" />}
      </span>
      <span style={{ minWidth: 0 }}>
        <span style={{ fontSize: 15, fontWeight: 600, textDecoration: on ? "line-through" : "none", opacity: on ? 0.7 : 1 }}>{title}</span>
        {hint && <span style={{ display: "block", fontSize: 12, color: "var(--muted)" }}>{hint}</span>}
      </span>
    </button>
  );
}

function Counter({ name, done, target, today, onToggle, busy }) {
  const pct = Math.min(100, (done / target) * 100);
  return (
    <div style={{ flex: 1, minWidth: 140, border: "1px solid var(--border)", borderRadius: 12, padding: 12 }}>
      <div style={label}>{name}</div>
      <div style={{ fontSize: 22, fontWeight: 800, margin: "2px 0 6px" }}>{done}<span style={{ fontSize: 14, color: "var(--muted)", fontWeight: 600 }}> of {target}</span></div>
      <div style={{ height: 5, borderRadius: 5, background: "var(--border)", overflow: "hidden", marginBottom: 8 }}>
        <div style={{ width: `${pct}%`, height: "100%", background: done >= target ? "var(--pos-text)" : "var(--accent)" }} />
      </div>
      <button className={today ? "btn-secondary" : "btn-primary"} disabled={busy} onClick={onToggle}
        style={{ width: "100%", padding: "7px 0", fontSize: 13 }}>{today ? "Done today ✓" : "Done today"}</button>
    </div>
  );
}

function Trend({ checkins }) {
  if (checkins.length < 2) return null;
  const W = 260, H = 70, pad = 6;
  const x = i => pad + (i * (W - 2 * pad)) / (checkins.length - 1);
  const y = v => H - pad - (v / 10) * (H - 2 * pad);
  const line = key => checkins.map((c, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(c[key]).toFixed(1)}`).join(" ");
  return (
    <div style={{ marginTop: 10 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label="Control and stress by week">
        <path d={line("control")} fill="none" stroke="var(--pos-text)" strokeWidth="2.5" strokeLinecap="round" />
        <path d={line("stress")} fill="none" stroke="var(--muted)" strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" />
      </svg>
      <div style={{ display: "flex", gap: 14, fontSize: 12, color: "var(--muted)" }}>
        <span><span style={{ color: "var(--pos-text)", fontWeight: 700 }}>━</span> Control</span>
        <span>┅ Stress</span>
        <span style={{ marginLeft: "auto" }}>{checkins.map(c => (c.week ? `W${c.week}` : "Start")).join(" · ")}</span>
      </div>
    </div>
  );
}

function CheckinForm({ due, onSave, busy }) {
  const [f, setF] = useState({ control: 5, stress: 5, minutes: "", drinks: "" });
  const slider = (key, name, low, high) => (
    <label style={{ display: "block", marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 600 }}>
        <span>{name}</span><span>{f[key]} / 10</span>
      </div>
      <input type="range" min="0" max="10" value={f[key]} onChange={e => setF({ ...f, [key]: +e.target.value })}
        style={{ width: "100%", accentColor: "var(--accent)" }} />
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--muted)" }}><span>{low}</span><span>{high}</span></div>
    </label>
  );
  return (
    <div style={{ border: "1px solid var(--accent-border, var(--border))", background: "var(--accent-bg)", borderRadius: 12, padding: 12, marginTop: 12 }}>
      <div style={{ fontWeight: 700, marginBottom: 2 }}>{due.baseline ? "Your starting point" : "Weekly check-in"}</div>
      <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 10 }}>
        {due.baseline ? "How things are now, before you start. 30 seconds." : `For the week of ${nice(due.week_start)}. 30 seconds.`}
      </div>
      {slider("control", "Control", "none", "full")}
      {slider("stress", "Stress about it", "calm", "very")}
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        <label style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>Time (min, roughly)
          <input type="number" inputMode="decimal" min="0" step="0.5" value={f.minutes} onChange={e => setF({ ...f, minutes: e.target.value })}
            placeholder="optional" style={{ width: "100%", marginTop: 4 }} />
        </label>
        <label style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>Drinks this week
          <input type="number" inputMode="numeric" min="0" value={f.drinks} onChange={e => setF({ ...f, drinks: e.target.value })}
            placeholder="optional" style={{ width: "100%", marginTop: 4 }} />
        </label>
      </div>
      <button className="btn-primary" disabled={busy} style={{ padding: "9px 18px" }}
        onClick={() => onSave({ ...f, week_start: due.week_start })}>Save check-in</button>
    </div>
  );
}

function Setup({ onStart, busy }) {
  const [start, setStart] = useState(nextMonday);
  const [gym, setGym] = useState(new Set([0, 2, 4, 5]));
  const flip = d => setGym(s => { const n = new Set(s); n.has(d) ? n.delete(d) : n.add(d); return n; });
  return (
    <>
      <div style={{ fontSize: 14, color: "var(--muted)", lineHeight: 1.5, margin: "4px 0 12px" }}>
        8 weeks: daily habits, gym, then practice in four phases. Gym days get a 1-hour slot in your day plan around work.
        Private: never in emails, the widget or Aurora.
      </div>
      <label style={{ fontSize: 13, fontWeight: 600 }}>Start
        <input type="date" value={start} onChange={e => setStart(e.target.value)} style={{ display: "block", marginTop: 4 }} />
      </label>
      <div style={{ fontSize: 13, fontWeight: 600, margin: "12px 0 6px" }}>Gym days</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        {DAYS.map((n, i) => (
          <button key={n} onClick={() => flip(i)} aria-pressed={gym.has(i)}
            style={{ minWidth: 44, minHeight: 36, borderRadius: 100, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                     border: `1px solid ${gym.has(i) ? "var(--accent)" : "var(--border)"}`,
                     background: gym.has(i) ? "var(--accent-bg)" : "transparent", color: gym.has(i) ? "var(--accent-text)" : "var(--muted)" }}>{n}</button>
        ))}
      </div>
      <button className="btn-primary" disabled={busy || !start || gym.size === 0} style={{ padding: "10px 20px" }}
        onClick={() => onStart({ start_date: start, gym_days: [...gym].sort() })}>Start the plan</button>
    </>
  );
}

// The parent (My day) loads the plan with wellAPI.get() and passes it in, so the
// briefing at the top and Today's read use the same numbers.
export default function WellPlanCard({ well: d, setWell: setD, onSmokeChange }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(true);

  const act = useCallback(async (fn, after) => {
    setBusy(true); setErr("");
    try { setD(await fn()); after && after(); }
    catch (e) { setErr(e.message || "Couldn't save."); }
    finally { setBusy(false); }
  }, [setD]);

  if (!d) return null;
  const card = { marginBottom: 14 };

  if (!d.plan) {
    return (
      <div className="card" style={card}>
        <div style={label}>8-week plan</div>
        <Setup busy={busy} onStart={body => act(() => wellAPI.start(body))} />
        {err && <div style={{ color: "var(--neg-text)", fontSize: 13, marginTop: 8 }}>{err}</div>}
      </div>
    );
  }

  const tick = (item, done) => act(() => wellAPI.tick({ item, done }), item === "smoke_free" ? onSmokeChange : null);
  const doneCount = d.daily.filter(i => i.done).length;
  const before = d.week === 0, after = d.week > d.weeks;

  return (
    <div className="card" style={card}>
      <button onClick={() => setOpen(o => !o)} style={{ all: "unset", cursor: "pointer", display: "block", width: "100%" }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
          <span style={label}>8-week plan</span>
          <span style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>
            {d.streak > 0 && <span style={{ color: "var(--pos-text)" }}>{d.streak}-day streak · </span>}
            {doneCount}/{d.daily.length} today <Icon name={open ? "chevron-up" : "chevron-down"} size={12} />
          </span>
        </div>
        <div style={{ fontSize: 18, fontWeight: 800, marginTop: 4 }}>
          {before ? `Starts ${nice(d.plan.start_date)}` : after ? "8 weeks done" : `Week ${d.week} of ${d.weeks} · ${d.phase.name}`}
        </div>
        <div style={{ display: "flex", gap: 3, margin: "8px 0 2px" }}>
          {Array.from({ length: d.weeks }, (_, i) => (
            <div key={i} style={{ flex: 1, height: 5, borderRadius: 3,
                                  background: i + 1 < d.week || after ? "var(--pos-text)" : i + 1 === d.week ? "var(--accent)" : "var(--border)" }} />
          ))}
        </div>
      </button>

      {open && (
        <>
          <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.5, margin: "8px 0 4px" }}>
            {before ? "Use these days to fill in your starting point below and get the daily habits going."
              : after ? "Keep the habits going. If things haven't improved much, a doctor or a pelvic floor physio is the normal next step."
              : d.phase.what}
          </div>

          <div style={{ ...label, marginTop: 12 }}>Today</div>
          {d.daily.map(i => <Check key={i.key} on={i.done} title={i.label} hint={i.hint} busy={busy} onClick={() => tick(i.key, !i.done)} />)}

          <div style={{ ...label, marginTop: 14, marginBottom: 6 }}>This week</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Counter name="Gym" {...d.weekly.gym} busy={busy} onToggle={() => tick("gym", !d.weekly.gym.today)} />
            {d.weekly.practice.on && <Counter name="Practice" {...d.weekly.practice} busy={busy}
              onToggle={() => tick("practice", !d.weekly.practice.today)} />}
          </div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 6 }}>
            Gym days: {d.plan.gym_days.map(i => DAYS[i]).join(", ")}. Ticking the gym slot in your day plan counts too.
          </div>

          {!d.checkin_due.done && (before || new Date().getDay() === 0 || d.week > 1) &&
            <CheckinForm due={d.checkin_due} busy={busy} onSave={body => act(() => wellAPI.checkin(body))} />}
          <Trend checkins={d.checkins} />

          {d.review && (
            <div style={{ marginTop: 12, padding: 12, borderRadius: 12, border: "1px solid var(--border)" }}>
              <div style={{ fontWeight: 700 }}>Your 8 weeks</div>
              {d.review.first ? (
                <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4, lineHeight: 1.5 }}>
                  Control {d.review.first.control} → {d.review.last.control} · stress {d.review.first.stress} → {d.review.last.stress}
                  {d.review.first.minutes != null && d.review.last.minutes != null && ` · time ${d.review.first.minutes} → ${d.review.last.minutes} min`}.
                  {" "}{d.review.improved ? "Real progress: keep the habits going."
                    : "Not much change yet. That's common, and a doctor or pelvic floor physio can help a lot; it's a normal next step."}
                </div>
              ) : <div style={{ fontSize: 13, color: "var(--muted)" }}>Fill in a check-in to see how far you've come.</div>}
            </div>
          )}

          {err && <div style={{ color: "var(--neg-text)", fontSize: 13, marginTop: 8 }}>{err}</div>}
          <button className="btn-ghost" disabled={busy} style={{ marginTop: 10, padding: "6px 0", fontSize: 12, color: "var(--muted)" }}
            onClick={() => window.confirm("End the 8-week plan? Your gym slots stop too.") && act(() => wellAPI.end())}>
            End plan
          </button>
        </>
      )}
    </div>
  );
}
