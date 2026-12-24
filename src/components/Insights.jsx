import { useEffect, useState } from "react";
import { Bar, BarChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Icon from "./Icon";
import { financialPlannerAPI } from "../utils/api";

// Analytics > Insights: the next 30 days of the bank balance, interest and fees,
// subscriptions, category trends and the cost of smoking. Backend:
// financial_planner/insights_more.py. Colours from the validated palette.
const BLUE = "#0070f3", GREEN = "#059669", AMBER = "#d97706", RED = "#e11d48";
const TIP = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 };
const num = v => parseFloat(v) || 0;
const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const mon = ym => new Date(`${ym}-15T12:00:00`).toLocaleDateString("en-US", { month: "short" });

function Section({ title, sub, children }) {
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ fontWeight: 700, fontSize: 16 }}>{title}</div>
      {sub && <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2, marginBottom: 12 }}>{sub}</div>}
      {children}
    </div>
  );
}

function Stat({ label, value, color, sub }) {
  return (
    <div style={{ flex: "1 1 120px", background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 10, padding: "10px 12px" }}>
      <div style={{ fontSize: 10, fontWeight: 600, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.4px" }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: color || "var(--text)", marginTop: 2 }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function Forecast({ f, fmt }) {
  const [showAll, setShowAll] = useState(false);
  const low = num(f.lowest.balance), od = num(f.overdraft);
  const tone = low < -od ? RED : low < 0 ? AMBER : GREEN;
  const data = f.points.map(p => ({ date: p.date, balance: num(p.balance) }));
  return (
    <Section title="Next 30 days" sub={f.known_start ? `Your bank balance day by day, starting from ${f.source}. Payments from Planner; ticked ones are left out.`
                                                      : "Add your bank balance (Accounts) for a real starting point. This starts from $0."}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <Stat label="Now" value={fmt(f.start)} />
        <Stat label="Lowest" value={fmt(f.lowest.balance)} color={tone} sub={day(f.lowest.date)} />
        {od > 0 && <Stat label="Overdraft" value={fmt(f.overdraft)} sub="the bank allows" />}
      </div>
      {f.below_zero.length > 0 && (
        <div style={{ padding: "10px 12px", borderRadius: 8, marginBottom: 12, fontSize: 13, lineHeight: 1.5,
                      background: f.past_overdraft ? "var(--neg-bg)" : "var(--warn-bg)",
                      border: `1px solid ${f.past_overdraft ? "var(--neg-border)" : "var(--warn-border)"}`,
                      color: f.past_overdraft ? "var(--neg-text)" : "var(--warn-text)" }}>
          <strong>{f.past_overdraft ? "Past your overdraft" : "Into overdraft"} from {day(f.below_zero[0].date)}</strong>
          {" "}(down to {fmt(f.lowest.balance)}). Moving a bill after pay day, or paying a card a little later, keeps you above it.
        </div>
      )}
      <div style={{ height: 180 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
            <XAxis dataKey="date" tickFormatter={day} tick={{ fontSize: 10, fill: "var(--muted)" }} interval={6} />
            <YAxis tick={{ fontSize: 10, fill: "var(--muted)" }} width={52} tickFormatter={v => `${Math.round(v / 100) / 10}k`} />
            <Tooltip formatter={v => [fmt(v), "Balance"]} labelFormatter={day} contentStyle={TIP} />
            <ReferenceLine y={0} stroke={AMBER} strokeDasharray="4 4" />
            {od > 0 && <ReferenceLine y={-od} stroke={RED} strokeDasharray="4 4" />}
            <Line type="stepAfter" dataKey="balance" stroke={BLUE} strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {f.no_date && f.no_date.length > 0 && (
        <div style={{ fontSize: 11, color: "var(--faint2)", marginTop: 6, lineHeight: 1.5 }}>
          No date set for {f.no_date.slice(0, 3).join(", ")}{f.no_date.length > 3 ? ` and ${f.no_date.length - 3} more` : ""}: counted
          carefully (payments at the start of the month, income at the end). Add their days in Planner for a sharper forecast.
        </div>
      )}
      {f.events.length > 0 && (
        <>
          <button className="btn-ghost" style={{ marginTop: 8, padding: "6px 0", fontSize: 12, color: "var(--accent-text)" }} onClick={() => setShowAll(v => !v)}>
            {showAll ? "Hide what's coming" : `What's coming (${f.events.length})`}
          </button>
          {showAll && f.events.map((e, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, padding: "6px 0", borderTop: "1px solid var(--subtle2)" }}>
              <span style={{ color: "var(--muted)", width: 56, flexShrink: 0 }}>{day(e.date)}</span>
              <span style={{ flex: 1, minWidth: 0 }}>{e.label}</span>
              <span style={{ fontWeight: 600, color: num(e.amount) > 0 ? GREEN : "var(--text)" }}>{num(e.amount) > 0 ? "+" : ""}{fmt(e.amount)}</span>
            </div>
          ))}
        </>
      )}
    </Section>
  );
}

function InterestFees({ r, fmt }) {
  const data = r.months.map(m => ({ month: m.month, interest: num(m.interest), fees: num(m.fees) }));
  if (!data.some(m => m.interest || m.fees)) {
    return <Section title="Interest and fees" sub="None found on your statements in the last 12 months." />;
  }
  return (
    <Section title="Interest and fees" sub="What your debts and accounts charged, from your statements. Paying down the highest rate shrinks these bars.">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <Stat label="This year" value={fmt(r.this_year)} color={RED} />
        <Stat label="Last 12 months" value={fmt(r.total)} />
      </div>
      <div style={{ height: 170 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
            <XAxis dataKey="month" tickFormatter={mon} tick={{ fontSize: 10, fill: "var(--muted)" }} />
            <YAxis tick={{ fontSize: 10, fill: "var(--muted)" }} width={44} />
            <Tooltip formatter={(v, n) => [fmt(v), n === "interest" ? "Interest" : "Fees"]} labelFormatter={mon} contentStyle={TIP} />
            <Bar dataKey="interest" stackId="a" fill={AMBER} isAnimationActive={false} />
            <Bar dataKey="fees" stackId="a" fill={RED} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div style={{ display: "flex", gap: 14, fontSize: 11, color: "var(--muted)", margin: "4px 0 10px" }}>
        <span><span style={{ display: "inline-block", width: 10, height: 10, background: AMBER, borderRadius: 2, marginRight: 5 }} />Interest</span>
        <span><span style={{ display: "inline-block", width: 10, height: 10, background: RED, borderRadius: 2, marginRight: 5 }} />Fees</span>
      </div>
      {r.by_account.map(a => (
        <div key={a.account} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "6px 0", borderTop: "1px solid var(--subtle2)" }}>
          <span>{a.account}</span>
          <span><strong>{fmt(a.total)}</strong>{num(a.fees) > 0 && <span style={{ color: "var(--muted)" }}> ({fmt(a.fees)} fees)</span>}</span>
        </div>
      ))}
    </Section>
  );
}

function Subscriptions({ r, fmt }) {
  if (!r.items.length) return <Section title="Subscriptions" sub="No active subscriptions found on your statements." />;
  return (
    <Section title="Subscriptions" sub="Regular charges on your statements that look like subscriptions.">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        <Stat label="A month" value={fmt(r.monthly_total)} />
        <Stat label="A year" value={fmt(r.yearly_total)} />
      </div>
      {r.items.map(s => (
        <div key={s.name} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: "1px solid var(--subtle2)" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, overflowWrap: "anywhere" }}>{s.name}</div>
            <div style={{ fontSize: 11, color: "var(--muted)" }}>
              {s.frequency}{s.account ? ` · ${s.account}` : ""}{s.next_date ? ` · next ${day(s.next_date)}` : ""}
            </div>
          </div>
          {s.went_up_from && <span style={{ fontSize: 11, fontWeight: 700, color: RED, whiteSpace: "nowrap" }}>up from {fmt(s.went_up_from)}</span>}
          {s.new && <span style={{ fontSize: 11, fontWeight: 700, color: AMBER }}>new</span>}
          <span style={{ fontWeight: 700, fontSize: 14, whiteSpace: "nowrap" }}>{fmt(s.amount)}</span>
        </div>
      ))}
    </Section>
  );
}

function Trends({ r, fmt }) {
  const cats = r.categories.filter(c => num(c.this_month) > 0 || num(c.usual) > 0).slice(0, 8);
  if (!cats.length) return null;
  const label = mon(r.month);
  return (
    <Section title="Compared with usual" sub={`${label} against your usual month (the ${r.months_compared} months before with statements).${r.day_share < 1 ? " This month so far, scaled to a full month." : ""}`}>
      {cats.map(c => {
        const max = Math.max(num(c.pace), num(c.usual), 1);
        return (
          <div key={c.category} style={{ padding: "8px 0", borderTop: "1px solid var(--subtle2)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
              <span style={{ fontWeight: 600 }}>{c.category}{c.above && <span style={{ color: RED, fontWeight: 700 }}> ↑ above usual</span>}</span>
              <span><strong>{fmt(c.this_month)}</strong> <span style={{ color: "var(--muted)" }}>vs {fmt(c.usual)}</span></span>
            </div>
            <div style={{ position: "relative", height: 6, background: "var(--subtle2)", borderRadius: 3, marginTop: 6 }}>
              <div style={{ position: "absolute", inset: 0, width: `${(num(c.pace) / max) * 100}%`, background: c.above ? RED : BLUE, borderRadius: 3 }} />
              <div style={{ position: "absolute", top: -3, bottom: -3, left: `${(num(c.usual) / max) * 100}%`, width: 2, background: "var(--text)" }} title="usual" />
            </div>
          </div>
        );
      })}
      <div style={{ fontSize: 11, color: "var(--faint2)", marginTop: 8 }}>The line marks your usual month.</div>
    </Section>
  );
}

function Habit({ r, fmt }) {
  if (num(r.last_6_months) <= 0) return null;
  const data = r.months.map(m => ({ month: m.month, amount: num(m.amount) }));
  return (
    <Section title={r.category} sub="What it's cost you, and what that money could do instead.">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <Stat label="Last 6 months" value={fmt(r.last_6_months)} color={RED} />
        <Stat label="A year at this rate" value={fmt(r.per_year)} />
      </div>
      <div style={{ height: 120 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
            <XAxis dataKey="month" tickFormatter={mon} tick={{ fontSize: 10, fill: "var(--muted)" }} />
            <YAxis hide />
            <Tooltip formatter={v => [fmt(v), r.category]} labelFormatter={mon} contentStyle={TIP} />
            <Bar dataKey="amount" fill={AMBER} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {r.if_on_debt && r.if_on_debt.months > 0 && (
        <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: 8, background: "var(--pos-bg)", border: "1px solid var(--pos-border)",
                      color: "var(--pos-text)", fontSize: 13, lineHeight: 1.5 }}>
          <Icon name="target" size={13} /> Put {fmt(r.per_month)} a month on your debts instead and you'd be debt-free
          <strong> {r.if_on_debt.months} month{r.if_on_debt.months === 1 ? "" : "s"} sooner</strong>, saving about {fmt(r.if_on_debt.interest_saved)} in interest.
        </div>
      )}
    </Section>
  );
}

export default function Insights({ fmt, refreshKey }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { financialPlannerAPI.getInsights().then(setData).catch(e => setErr(e.message || "Couldn't load insights.")); }, [refreshKey]);
  if (err) return <div style={{ color: "var(--neg-text)" }}>{err}</div>;
  if (!data) return <div style={{ color: "var(--muted)", padding: 20 }}>Working it out...</div>;
  return (
    <div style={{ maxWidth: 760 }}>
      <Forecast f={data.forecast} fmt={fmt} />
      <InterestFees r={data.interest_fees} fmt={fmt} />
      <Subscriptions r={data.subscriptions} fmt={fmt} />
      <Trends r={data.trends} fmt={fmt} />
      <Habit r={data.habit} fmt={fmt} />
    </div>
  );
}
