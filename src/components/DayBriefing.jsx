import { useEffect, useState } from "react";
import Icon from "./Icon";
import { READS, readFor } from "./planReads";

// My day's top: a briefing (greeting, date, the day in one line, what's next,
// three numbers) and Today's read, a short piece for each day of the 8-week plan.

const serif = "Georgia, 'Iowan Old Style', 'Times New Roman', serif";
export const sectionLabel = {
  display: "flex", alignItems: "center", gap: 10, fontSize: 11, fontWeight: 700, color: "var(--muted)",
  textTransform: "uppercase", letterSpacing: "1.2px", margin: "26px 2px 10px",
};

export function Section({ children, right }) {
  return (
    <div style={sectionLabel}>
      <span>{children}</span>
      <span style={{ flex: 1, height: 1, background: "var(--border)" }} />
      {right}
    </div>
  );
}

function greeting(h) {
  return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function Ring({ value, total, size = 46 }) {
  const r = (size - 6) / 2, c = 2 * Math.PI * r, pct = total ? Math.min(1, value / total) : 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="5" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#7dd3fc" strokeWidth="5" strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  );
}

function Stat({ value, label, sub, ring }) {
  return (
    <div style={{ flex: "1 1 0", minWidth: 0, display: "flex", alignItems: "center", gap: 10, padding: "12px 12px",
                  borderRadius: 14, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)" }}>
      {ring && <Ring {...ring} />}
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.3px" }}>{value}</div>
        <div style={{ fontSize: 11, fontWeight: 600, color: "rgba(255,255,255,0.6)", textTransform: "uppercase", letterSpacing: "0.6px", marginTop: 2 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)" }}>{sub}</div>}
      </div>
    </div>
  );
}

export function DayHero({ data, well }) {
  const now = new Date(`${data.now}:00`);
  const hhmm = data.now.slice(11, 16);
  const plan = data.plans.today;
  const slots = plan ? plan.slots : [];
  const done = slots.filter(s => s.done).length;
  const current = slots.find(s => !s.done && s.start <= hhmm && hhmm < s.end);
  const next = slots.find(s => !s.done && s.start > hhmm);
  const gymDay = well?.plan && well.plan.gym_days.includes((now.getDay() + 6) % 7) && well.week >= 1 && well.week <= well.weeks;
  const habits = well?.plan ? well.daily.filter(i => i.done).length : null;

  const parts = [];
  if (data.today_work?.length) parts.push(`Work ${data.today_work.map(([s, e]) => `${s}–${e}`).join(", ")}`);
  else parts.push("Day off");
  if (plan) parts.push(slots.length - done ? `${slots.length - done} thing${slots.length - done === 1 ? "" : "s"} left` : "Plan done");
  else parts.push("Not planned yet");
  if (gymDay) parts.push(well.weekly.gym.today ? "Gym done" : "Gym day");
  if (well?.plan && well.week >= 1 && well.week <= well.weeks) parts.push(`Week ${well.week} of ${well.weeks}`);

  return (
    <div style={{ borderRadius: 22, padding: "22px 20px 18px", marginBottom: 6, color: "#f1f5f9", position: "relative", overflow: "hidden",
                  background: "radial-gradient(120% 90% at 100% 0%, rgba(125,211,252,0.18), transparent 55%), linear-gradient(160deg, #0b1220 0%, #16213a 100%)",
                  boxShadow: "0 10px 30px rgba(2,6,23,0.25)" }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "1.6px", color: "#7dd3fc", textTransform: "uppercase" }}>
        {now.toLocaleDateString("en-US", { weekday: "long" })} · {now.toLocaleDateString("en-US", { month: "long", day: "numeric" })}
      </div>
      <div style={{ fontFamily: serif, fontSize: 32, fontWeight: 700, lineHeight: 1.15, margin: "6px 0 6px", letterSpacing: "-0.4px" }}>
        {greeting(now.getHours())}.
      </div>
      <div style={{ fontSize: 15, color: "rgba(241,245,249,0.78)", lineHeight: 1.5 }}>{parts.join(" · ")}</div>

      {(current || next) && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14, padding: "10px 12px", borderRadius: 12,
                      background: "rgba(125,211,252,0.1)", border: "1px solid rgba(125,211,252,0.25)" }}>
          <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: "1px", color: current ? "#0b1220" : "#7dd3fc",
                         background: current ? "#7dd3fc" : "transparent", border: current ? "none" : "1px solid #7dd3fc",
                         borderRadius: 100, padding: "3px 8px" }}>{current ? "NOW" : "UP NEXT"}</span>
          <span style={{ fontWeight: 700, fontSize: 15, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {(current || next).title}
          </span>
          <span style={{ fontSize: 13, color: "rgba(241,245,249,0.7)", fontVariantNumeric: "tabular-nums" }}>
            {current ? `until ${current.end}` : next.start}
          </span>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <Stat value={plan ? `${done}/${slots.length}` : "—"} label="Plan" ring={plan ? { value: done, total: slots.length || 1 } : null} />
        {habits !== null && <Stat value={`${habits}/${well.daily.length}`} label="Habits" sub={well.streak ? `${well.streak}-day streak` : null} />}
        {data.smoke && <Stat value={data.smoke.streak ?? 0} label="Smoke-free" sub={data.smoke.streak === 1 ? "day" : "days"} />}
      </div>
    </div>
  );
}

export function TodayRead({ well }) {
  const today = well?.plan ? Math.min(well.day, READS.length + 3) : 0;
  const [day, setDay] = useState(today);
  useEffect(() => { setDay(today); }, [today]);
  if (!well) return null;
  const read = readFor(day);
  const minutes = Math.max(1, Math.round(read.body.join(" ").split(/\s+/).length / 200));
  const where = day < 1 ? "Before you start" : day > READS.length ? "Keep going"
    : `Day ${day} of ${READS.length} · ${["Reset", "Reset", "Train control", "Train control", "Build the skill", "Build the skill", "Put it together", "Put it together"][Math.ceil(day / 7) - 1]}`;
  const canBack = day > 1, canNext = day < today;

  return (
    <article className="card" style={{ padding: "20px 20px 14px", borderRadius: 18 }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "1.2px", color: "var(--accent-text)", textTransform: "uppercase" }}>
        {where} · {minutes} min read
      </div>
      <h2 style={{ fontFamily: serif, fontSize: 24, lineHeight: 1.25, margin: "8px 0 10px", letterSpacing: "-0.2px" }}>{read.title}</h2>
      {read.body.map((p, i) => (
        <p key={i} style={{ fontSize: 16, lineHeight: 1.7, margin: "0 0 12px", color: "var(--text)",
                            ...(i === 0 ? { fontSize: 17 } : {}) }}>{p}</p>
      ))}
      <div style={{ display: "flex", alignItems: "center", gap: 8, borderTop: "1px solid var(--border)", paddingTop: 10, marginTop: 4 }}>
        <button className="btn-ghost" disabled={!canBack} onClick={() => setDay(d => d - 1)}
          style={{ padding: "6px 4px", fontSize: 13, color: canBack ? "var(--accent-text)" : "var(--muted)", display: "inline-flex", alignItems: "center", gap: 4 }}>
          <Icon name="chevron-left" size={14} /> Earlier
        </button>
        <span style={{ flex: 1, textAlign: "center", fontSize: 12, color: "var(--muted)" }}>
          {day !== today && today > 0 && <button className="btn-ghost" onClick={() => setDay(today)} style={{ fontSize: 12, padding: 4, color: "var(--accent-text)" }}>Back to today</button>}
        </span>
        <button className="btn-ghost" disabled={!canNext} onClick={() => setDay(d => d + 1)}
          style={{ padding: "6px 4px", fontSize: 13, color: canNext ? "var(--accent-text)" : "var(--muted)", display: "inline-flex", alignItems: "center", gap: 4 }}>
          Later <Icon name="chevron-right" size={14} />
        </button>
      </div>
    </article>
  );
}
