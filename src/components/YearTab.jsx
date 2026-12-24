import { useEffect, useState } from "react";
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { accountsAPI } from "../utils/api";
import Icon, { stripEmoji } from "./Icon";

// Analytics → Year: one year's income and expenses from the statements, the same
// figures as Accounts. Months with missing statements are marked: they make a year's
// totals too low, so the average and the comparison leave them out.

const TOOLTIP_STYLE = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 };
const NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const n = v => parseFloat(v) || 0;
const name = ym => NAMES[Number(ym.slice(5)) - 1];
const muted = { fontSize: 12, color: "var(--muted)" };

// "Jan, Feb and Mar"
const list = names => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]);

function Figure({ label, value, sub, color }) {
  return (
    <div style={{ flex: "1 1 130px", minWidth: 0 }}>
      <div style={muted}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color: color || "var(--text)", marginTop: 2 }}>{value}</div>
      {sub && <div style={{ ...muted, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

export function YearView({ data, fmt, onPick = () => {} }) {
  if (!data.years.length) {
    return <div className="card" style={{ color: "var(--muted)", fontSize: 14 }}>Add your income and expenses, or import a bank statement in Expenses, to see your year here.</div>;
  }
  const shown = data.months.filter(m => m.status !== "future");
  const typed = data.source === "typed";              // no statements: from the entries typed in
  const none = shown.filter(m => m.status === "none").map(m => name(m.month));
  const part = shown.filter(m => m.status === "part").map(m => name(m.month));
  const chart = data.months.map(m => ({ name: name(m.month), Income: n(m.income), Expenses: n(m.expenses) }));
  const whole = v => fmt(v).replace(/\.\d+$/, "");
  const c = data.compare;
  const biggest = Math.max(...data.categories.map(k => n(k.total)), 1);
  const cell = { padding: "8px 8px", borderTop: "1px solid var(--border)", textAlign: "right", whiteSpace: "nowrap" };
  const head = { ...cell, borderTop: "none", fontWeight: 600, color: "var(--muted)", fontSize: 12 };
  const Chart = (
    <BarChart data={chart} barGap={2}>
      <XAxis dataKey="name" interval={0} tick={{ fill: "var(--faint2)", fontSize: 10 }} axisLine={false} tickLine={false} />
      <YAxis tick={{ fill: "var(--faint2)", fontSize: 10 }} axisLine={false} tickLine={false} width={58} tickFormatter={whole} />
      <Tooltip formatter={v => fmt(v)} contentStyle={TOOLTIP_STYLE} />
      <Legend itemSorter={null} wrapperStyle={{ fontSize: 12 }} />
      <Bar dataKey="Income" fill="#059669" radius={[4, 4, 0, 0]} isAnimationActive={false} />
      <Bar dataKey="Expenses" fill="#0070f3" radius={[4, 4, 0, 0]} isAnimationActive={false} />
    </BarChart>
  );
  // More income or money kept is good; more spending isn't.
  const change = (label, f, goodUp) => {
    const diff = n(c[f].now) - n(c[f].before);
    const good = goodUp ? diff >= 0 : diff <= 0;
    return (
      <div key={f} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderTop: "1px solid var(--border)" }}>
        <span style={{ fontSize: 14 }}>{label}<span style={{ ...muted, display: "block" }}>{fmt(n(c[f].before))} → {fmt(n(c[f].now))}</span></span>
        <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: "nowrap", color: Math.abs(diff) < 0.01 ? "var(--muted)" : good ? "var(--pos-text)" : "var(--neg-text)" }}>
          {Math.abs(diff) < 0.01 ? "Same" : `${fmt(Math.abs(diff))} ${diff > 0 ? "more" : "less"}`}
        </span>
      </div>
    );
  };

  return (
    <>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }} role="group" aria-label="Year">
        {data.years.map(y => (
          <button key={y} className={y === data.year ? "btn-primary" : "btn-secondary"} aria-pressed={y === data.year}
            style={{ padding: "7px 14px", fontSize: 13 }} onClick={() => onPick(y)}>{y}</button>
        ))}
      </div>

      {!typed && (none.length > 0 || part.length > 0) && (
        <div style={{ display: "flex", gap: 8, marginBottom: 14, padding: "10px 12px", borderRadius: 10, fontSize: 13, lineHeight: 1.45,
                      background: "var(--warn-bg)", border: "1px solid var(--warn-border)" }}>
          <Icon name="warning" size={16} color="var(--warn-text)" style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            {none.length > 0 && <>No bank statements for {list(none)}. </>}
            {part.length > 0 && <>Only part of {list(part)} is uploaded. </>}
            These totals cover what's uploaded so far.
          </span>
        </div>
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <Figure label={`Income ${data.year}`} value={fmt(n(data.income))} sub={data.average && `${fmt(n(data.average.income))} a month`} />
          <Figure label={`Expenses ${data.year}`} value={fmt(n(data.expenses))} sub={data.average && `${fmt(n(data.average.expenses))} a month`} />
          <Figure label={n(data.net) < 0 ? "Spent over your income" : "What you kept"} value={fmt(Math.abs(n(data.net)))}
            color={n(data.net) < 0 ? "var(--neg-text)" : "var(--pos-text)"}
            sub={n(data.net) >= 0 && data.kept_percent !== null ? `${data.kept_percent}% of your income` : null} />
        </div>
        <div style={{ ...muted, marginTop: 12, lineHeight: 1.45 }}>
          {typed ? "From the income and expenses you added." : "From your statements, the same figures as Accounts."}
          {data.average && ` Monthly averages use the ${data.complete_months} month${data.complete_months === 1 ? "" : "s"} ${typed ? "that are over and have entries" : "with full statements"}.`}
          {n(data.bank_charges) > 0 && ` Bank interest and fees (${fmt(n(data.bank_charges))}) aren't counted in expenses.`}
        </div>
      </div>

      {c && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-title">Compared with {c.year}</div>
          <div style={{ ...muted, margin: "2px 0 8px" }}>
            Only {typed ? "finished months with entries" : "months with full statements"} in both years: {list(c.months.map(name))}
          </div>
          {change("Income", "income", true)}
          {change("Expenses", "expenses", false)}
          {change("Kept", "net", true)}
        </div>
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-title" style={{ marginBottom: 12 }}>Month by month</div>
        <ResponsiveContainer width="100%" height={220}>{Chart}</ResponsiveContainer>
        <div style={{ overflowX: "auto", marginTop: 10 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead><tr>
              <th style={{ ...head, textAlign: "left" }}>Month</th><th style={head}>Income</th><th style={head}>Expenses</th><th style={head}>Left</th>
            </tr></thead>
            <tbody>
              {shown.map(m => (
                <tr key={m.month}>
                  <td style={{ ...cell, textAlign: "left" }}>
                    {name(m.month)}{m.status === "part" && !typed && <span style={{ ...muted, color: "var(--warn-text)" }}> part</span>}
                  </td>
                  {m.income === null ? <td colSpan={3} style={{ ...cell, color: "var(--muted)" }}>{typed ? "Nothing added" : "No statements"}</td> : <>
                    <td style={cell}>{fmt(n(m.income))}</td>
                    <td style={cell}>{fmt(n(m.expenses))}</td>
                    <td style={{ ...cell, fontWeight: 600, color: n(m.net) < 0 ? "var(--neg-text)" : "var(--text)" }}>
                      {n(m.net) < 0 ? "−" : ""}{fmt(Math.abs(n(m.net)))}</td>
                  </>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {data.categories.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-title">Where it went in {data.year}</div>
          {!typed && <div style={{ ...muted, margin: "2px 0 10px" }}>Payments to your cards are one group. What you bought with them is under Cards.</div>}
          {data.categories.map(k => (
            <div key={k.name} style={{ padding: "7px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 }}>
                <span style={{ minWidth: 0 }}>{stripEmoji(k.name)}</span>
                <span style={{ whiteSpace: "nowrap" }}>
                  <strong>{n(k.total) < 0 ? "−" : ""}{fmt(Math.abs(n(k.total)))}</strong>
                  {n(k.total) > 0 && n(data.expenses) > 0 && <span style={muted}> · {Math.round(n(k.total) / n(data.expenses) * 100)}%</span>}
                </span>
              </div>
              {n(k.total) > 0 && (
                <div style={{ height: 6, borderRadius: 3, background: "var(--subtle2)", marginTop: 5 }}>
                  <div style={{ height: 6, borderRadius: 3, background: "#0070f3", width: `${Math.max(n(k.total) / biggest * 100, 1)}%` }} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default function YearTab({ fmt, refreshKey }) {
  const [year, setYear] = useState(null);
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    accountsAPI.year(year).then(d => { if (live) { setData(d); setErr(""); } })
      .catch(e => { if (live) setErr(e.message || "Couldn't load your year."); });
    return () => { live = false; };
  }, [year, refreshKey]);
  if (err) return <div className="card" style={{ color: "var(--neg-text)", fontSize: 14 }}>{err}</div>;
  if (!data) return <div style={{ color: "var(--muted)", padding: 20 }}>Adding up your year...</div>;
  return <YearView data={data} fmt={fmt} onPick={setYear} />;
}
