import { useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Icon from "./Icon";
import { financialPlannerAPI } from "../utils/api";
import { updatedAgo } from "./AvailableBalance";
import IndiaTransfers from "./IndiaTransfers";
import Shortfall from "./Shortfall";

// Planner → Cash flow: the bank balance day by day, so a tight week shows up
// before it happens. The server works in CAD; this shows the app's currency.
const RANGES = [30, 60, 90];
const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plusDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return isoDay(d); };
const num = v => parseFloat(v) || 0;
const dayLabel = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const shortDay = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const eyebrow = { fontSize: 11, fontWeight: 600, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px" };
const fieldStyle = {
  width: "100%", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, padding: "9px 11px",
  fontSize: 13, color: "var(--text)", fontFamily: "inherit", boxSizing: "border-box",
};

export default function CashFlow({ fmt, refreshKey, recurring, debts, checklist, currency = "CAD", getRate = c => (c === "CAD" ? 1 : null), onPlannerChanged = () => {} }) {
  const rate = currency === "CAD" ? 1 : (getRate(currency) || 1);
  const [days, setDays] = useState(60);           // 30 / 60 / 90, or "dates" for a range
  const [from, setFrom] = useState(() => plusDays(0));
  const [to, setTo] = useState(() => plusDays(30));
  const custom = days === "dates";
  const rangeOk = !custom || (from && to && to > from);
  const [balanceText, setBalanceText] = useState("");
  // A cushion to keep in the bank; remembered on this device (cleared when another account signs in).
  const [keepText, setKeepText] = useState(() => { try { return localStorage.getItem("glacier_cash_keep") || ""; } catch { return ""; } });
  useEffect(() => { try { localStorage.setItem("glacier_cash_keep", keepText); } catch {} }, [keepText]);
  const keep = parseFloat(keepText) > 0 ? parseFloat(keepText) : 0;
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const balance = balanceText.trim() !== "" && !Number.isNaN(parseFloat(balanceText)) ? parseFloat(balanceText) / rate : null;

  useEffect(() => {
    let live = true;
    if (!rangeOk) return undefined;
    const timer = setTimeout(() => {
      const k = keep ? keep / rate : undefined;
      financialPlannerAPI.getCashFlow(custom ? { from, to, balance, keep: k } : { days, balance, keep: k })
        .then(d => { if (live) { setData(d); setError(""); } })
        .catch(() => { if (live) setError("Couldn't load your cash flow. Try again in a moment."); });
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [days, from, to, custom, rangeOk, balance, keep, rate, recurring, debts, checklist, refreshKey]);

  const points = useMemo(() => {
    if (!data) return [];
    const out = [{ date: data.from || data.today, balance: num(data.opening_balance ?? data.start_balance) * rate }];
    data.events.forEach(e => {
      const row = { date: e.date, balance: num(e.balance) * rate };
      if (out[out.length - 1].date === e.date) out[out.length - 1] = row;
      else out.push(row);
    });
    if (out[out.length - 1].date !== data.end) out.push({ date: data.end, balance: num(data.end_balance) * rate });
    return out.map(p => ({ ...p, time: new Date(`${p.date}T12:00:00`).getTime() }));
  }, [data, rate]);

  if (error) return <div className="card" style={{ color: "#dc2626", fontSize: 13 }}>{error}</div>;
  if (!data) return <div className="card" style={{ color: "var(--muted2)", fontSize: 13 }}>Working out your cash flow...</div>;

  const compact = v => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v);
  const byDay = [];
  data.events.forEach(e => {
    const last = byDay[byDay.length - 1];
    if (last && last.date === e.date) last.items.push(e);
    else byDay.push({ date: e.date, items: [e] });
  });
  const lowest = num(data.lowest);
  const later = data.from && data.from !== data.today;
  const span = later || custom ? `${shortDay(data.from || data.today)} – ${shortDay(data.end)}` : `next ${data.days} days`;

  return (
    <>
      {/* Warning first: it's the reason to open this tab */}
      <div className="card" style={{ marginBottom: 14, display: "flex", gap: 10, alignItems: "flex-start" }}>
        <Icon name={data.first_short ? "warning" : "check-circle"} size={16} color={data.first_short ? "#d97706" : "#059669"} style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ fontSize: 13, color: "var(--muted2)", lineHeight: 1.6 }}>
          {data.first_short
            ? <><strong style={{ color: "var(--text)" }}>You could run short on {dayLabel(data.first_short.date)}.</strong> {data.first_short.label} takes your balance to {fmt(data.first_short.balance)}.</>
            : <><strong style={{ color: "var(--text)" }}>Your balance stays above zero {later || custom ? `from ${shortDay(data.from)} to ${shortDay(data.end)}` : `for the next ${data.days} days`}.</strong> The lowest point is {fmt(lowest)} on {shortDay(data.lowest_date)}.</>}
        </div>
      </div>

      <Shortfall onChanged={onPlannerChanged} />

      {(data.away || []).length > 0 && (
        <div className="card" style={{ marginBottom: 14, display: "flex", gap: 10, alignItems: "flex-start" }}>
          <Icon name="calendar" size={16} style={{ flexShrink: 0, marginTop: 2, color: "var(--muted)" }} />
          <div style={{ fontSize: 13, color: "var(--muted2)", lineHeight: 1.6 }}>
            {data.away.map(a => <div key={a.left}><strong style={{ color: "var(--text)" }}>Away {shortDay(a.left)} – {shortDay(a.returned)}</strong> ({a.destination}): income is left out for those days.</div>)}
            <div style={{ fontSize: 12 }}>Change or remove the trip in your Citizenship record.</div>
          </div>
        </div>
      )}

      <div className="card" style={{ marginBottom: 14, display: "flex", flexWrap: "wrap", gap: 18 }}>
        <Kpi label="Balance now" value={fmt(data.start_balance)}
          sub={data.entered ? "as you entered"
            : data.balance_source === "typed" ? `${data.typed.account}, ${updatedAgo(data.typed.updated_at)}${(data.typed.pay_since || []).length ? `, + expected income since (${data.typed.pay_since.map(p => shortDay(p.date)).join(", ")})` : ""}${num(data.typed.paid_since) ? ", less what you've paid since" : ""}`
            : data.statement_date ? `statement of ${shortDay(data.statement_date)}` : "no statement yet"} />
        {later && <Kpi label={`Balance on ${shortDay(data.from)}`} value={fmt(data.opening_balance)} sub="expected" />}
        <Kpi label="Lowest point" value={fmt(lowest)} sub={shortDay(data.lowest_date)} />
        {data.highest != null && <Kpi label="Highest point" value={fmt(data.highest)} sub={shortDay(data.highest_date)} />}
        <Kpi label="Coming in" value={fmt(data.money_in)} sub={span} />
        <Kpi label="Going out" value={fmt(data.money_out)} sub={span} />
      </div>

      <div className="card" style={{ marginBottom: 14, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 200px" }}>
          <label htmlFor="cash-balance" style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--muted2)", marginBottom: 5 }}>
            My bank balance today ({currency})
          </label>
          <input id="cash-balance" type="number" style={fieldStyle} value={balanceText} placeholder="Check your bank app and enter it"
            onChange={e => setBalanceText(e.target.value)} />
        </div>
        <div style={{ display: "inline-flex", gap: 4, background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 8, padding: 3 }}>
          {RANGES.map(r => (
            <button key={r} onClick={() => setDays(r)} aria-pressed={days === r} style={{
              background: days === r ? "var(--accent)" : "transparent", color: days === r ? "var(--accent-ink)" : "var(--muted2)",
              border: "none", borderRadius: 6, padding: "6px 12px", fontWeight: 600, fontSize: 12, cursor: "pointer", fontFamily: "inherit",
            }}>{r} days</button>
          ))}
          <button onClick={() => setDays("dates")} aria-pressed={custom} style={{
            background: custom ? "var(--accent)" : "transparent", color: custom ? "var(--accent-ink)" : "var(--muted2)",
            border: "none", borderRadius: 6, padding: "6px 12px", fontWeight: 600, fontSize: 12, cursor: "pointer", fontFamily: "inherit",
          }}>Dates</button>
        </div>
        {custom && (
          <div style={{ flexBasis: "100%", display: "flex", flexWrap: "wrap", gap: 10 }}>
            <label style={{ flex: "1 1 140px", fontSize: 11, fontWeight: 600, color: "var(--muted2)" }}>From
              <input type="date" style={{ ...fieldStyle, marginTop: 5 }} value={from} min={plusDays(0)} onChange={e => setFrom(e.target.value)} />
            </label>
            <label style={{ flex: "1 1 140px", fontSize: 11, fontWeight: 600, color: "var(--muted2)" }}>To
              <input type="date" style={{ ...fieldStyle, marginTop: 5 }} value={to} min={from} max={plusDays(366)} onChange={e => setTo(e.target.value)} />
            </label>
            {!rangeOk && <div style={{ flexBasis: "100%", fontSize: 12, color: "#dc2626" }}>Pick a To date after the From date.</div>}
            {from < plusDays(0) && <div style={{ flexBasis: "100%", fontSize: 12, color: "var(--muted2)" }}>The balance is only known from today, so the run starts today.</div>}
          </div>
        )}
        {!data.entered && data.stale && (
          <div style={{ flexBasis: "100%", fontSize: 12, color: "var(--warn-text)" }}>
            Your latest bank statement is old, so enter today's balance for an accurate picture.
          </div>
        )}
      </div>

      <IndiaTransfers fmt={fmt} getRate={getRate} onChanged={onPlannerChanged} />

      <div className="card" style={{ marginBottom: 14 }}>
        <div className="card-title" style={{ marginBottom: 12 }}>Bank balance</div>
        <div style={{ width: "100%", height: 220 }}>
          <ResponsiveContainer>
            <LineChart data={points} margin={{ top: 6, right: 10, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border2)" />
              <XAxis dataKey="time" type="number" scale="time" domain={["dataMin", "dataMax"]} minTickGap={50}
                tickFormatter={t => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                tick={{ fontSize: 11, fill: "var(--muted2)" }} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
              <YAxis tickFormatter={compact} tick={{ fontSize: 11, fill: "var(--muted2)" }} tickLine={false} axisLine={false} width={44} />
              <ReferenceLine y={0} stroke="var(--muted)" strokeDasharray="4 3" />
              <Tooltip
                labelFormatter={t => new Date(t).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                formatter={v => [fmt(v / rate), "Balance"]}
                contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--text)" }}
                labelStyle={{ color: "var(--muted2)", marginBottom: 2 }} />
              <Line type="stepAfter" dataKey="balance" stroke="#0070f3" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <PayPeriods periods={data.periods || []} tightest={data.tightest} fmt={fmt} end={data.safe_ahead_to || data.end} keepText={keepText} setKeepText={setKeepText} currency={currency} />

      <MonthByMonth byDay={byDay} opening={data.opening_balance ?? data.start_balance} fmt={fmt} />

      <div style={{ fontSize: 11, color: "var(--muted2)", lineHeight: 1.6 }}>
        An estimate from your Recurring payments and debts. Everyday spending like groceries isn't included unless you add it there.
        Roommates' payments aren't shown; shared bills count at your share.
      </div>
    </>
  );
}

// Day by day, one section per month: a summary header (in, out, where the
// balance ends, loans and EMIs that end that month), then the days.
function MonthByMonth({ byDay, opening, fmt }) {
  const months = [];
  byDay.forEach(d => {
    const key = d.date.slice(0, 7);
    let m = months[months.length - 1];
    if (!m || m.key !== key) { m = { key, days: [] }; months.push(m); }
    m.days.push(d);
  });
  const [open, setOpen] = useState(() => new Set(months.slice(0, 1).map(m => m.key)));
  if (!months.length) {
    return <div className="card" style={{ marginBottom: 10, fontSize: 13, color: "var(--muted2)" }}>Nothing planned. Add your pay and bills in the Recurring tab.</div>;
  }
  let start = num(opening);
  return (
    <div style={{ marginBottom: 10 }}>
      <div className="card-title" style={{ margin: "4px 2px 8px" }}>Month by month</div>
      {months.map(m => {
        const items = m.days.flatMap(d => d.items);
        const moneyIn = items.filter(e => num(e.amount) > 0).reduce((t, e) => t + num(e.amount), 0);
        const moneyOut = items.filter(e => num(e.amount) < 0).reduce((t, e) => t - num(e.amount), 0);
        const end = num(items[items.length - 1].balance);
        const low = Math.min(start, ...items.map(e => num(e.balance)));
        const ending = items.filter(e => e.final);
        const from = start;
        start = end;
        const isOpen = open.has(m.key);
        const toggle = () => setOpen(prev => { const n = new Set(prev); n.has(m.key) ? n.delete(m.key) : n.add(m.key); return n; });
        const title = new Date(`${m.key}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
        return (
          <div key={m.key} className="card" style={{ marginBottom: 10, padding: 0, overflow: "hidden" }}>
            <button onClick={toggle} aria-expanded={isOpen} style={{
              width: "100%", textAlign: "left", background: "transparent", border: "none", cursor: "pointer",
              padding: "14px 16px", fontFamily: "inherit", color: "var(--text)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
                <span style={{ fontSize: 16, fontWeight: 800 }}>{title}</span>
                <span style={{ fontSize: 12, color: "var(--muted2)", whiteSpace: "nowrap" }}>{isOpen ? "Hide days ▴" : `${items.length} payments ▾`}</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "8px 12px", marginTop: 10 }}>
                <MonthStat label="Coming in" value={`+${fmt(moneyIn)}`} color="#059669" />
                <MonthStat label="Going out" value={fmt(moneyOut)} />
                <MonthStat label="Lowest" value={fmt(low)} color={low < 0 ? "#dc2626" : undefined} />
                <MonthStat label={`Starts ${fmt(from)} · ends`} value={fmt(end)} color={end < 0 ? "#dc2626" : undefined} />
              </div>
              {ending.length > 0 && (
                <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {ending.map((e, i) => (
                    <span key={i} style={{ fontSize: 11, fontWeight: 700, color: "#059669", background: "var(--pos-bg)",
                      border: "1px solid var(--pos-border)", borderRadius: 999, padding: "3px 9px" }}>
                      Ends this month: {e.label.replace(/ (minimum )?payment$/, "")} · {shortDay(e.date)}
                    </span>
                  ))}
                </div>
              )}
            </button>
            {isOpen && (
              <div style={{ padding: "0 16px 10px", borderTop: "1px solid var(--subtle2)" }}>
                <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 8, fontSize: 11, fontWeight: 600, color: "var(--muted2)", padding: "8px 0 4px" }}>
                  <div>Item</div><div style={{ textAlign: "right" }}>In</div><div style={{ textAlign: "right" }}>Out</div><div style={{ textAlign: "right" }}>Balance</div>
                </div>
                {m.days.map((d, i) => (
                  <div key={d.date} style={{ padding: "8px 0", borderTop: i ? "1px solid var(--subtle2)" : "none" }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text)", marginBottom: 3 }}>{dayLabel(d.date)}</div>
                    {d.items.map((e, j) => (
                      <div key={`${e.label}-${j}`} style={{ display: "grid", gridTemplateColumns: COLS, gap: 8, fontSize: 13, padding: "2px 0", alignItems: "baseline" }}>
                        <div style={{ color: "var(--muted2)", minWidth: 0, overflowWrap: "anywhere" }}>
                          {e.label}{e.estimate ? " · estimate" : ""}{e.no_due_day ? " · no due day set" : ""}
                          {e.final && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: "#059669", background: "var(--pos-bg)", border: "1px solid var(--pos-border)", borderRadius: 4, padding: "1px 5px", whiteSpace: "nowrap" }}>Last payment</span>}
                        </div>
                        <div style={{ textAlign: "right", fontWeight: 600, color: "#059669", whiteSpace: "nowrap" }}>{num(e.amount) > 0 ? fmt(e.amount) : ""}</div>
                        <div style={{ textAlign: "right", fontWeight: 600, color: "var(--text)", whiteSpace: "nowrap" }}>{num(e.amount) < 0 ? fmt(-num(e.amount)) : ""}</div>
                        <div style={{ textAlign: "right", color: num(e.balance) < 0 ? "#dc2626" : "var(--muted2)", whiteSpace: "nowrap" }}>{fmt(e.balance)}</div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function MonthStat({ label, value, color }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 11, color: "var(--muted2)" }}>{label}</div>
      <div style={{ fontSize: 15, fontWeight: 800, color: color || "var(--text)", marginTop: 1 }}>{value}</div>
    </div>
  );
}

const COLS = "minmax(0, 1fr) 72px 72px 80px";

// Paycheque by paycheque: what's safe to spend from each pay, then where the
// balance goes until the next one. Safe amounts add up: spending one never
// leaves a later paycheque short.
function PayPeriods({ periods, tightest, fmt, end, keepText, setKeepText, currency }) {
  if (!periods.length) return null;
  const small = { fontSize: 11, color: "var(--muted2)" };
  const stat = neg => ({ fontSize: 14, fontWeight: 700, color: neg ? "#dc2626" : "var(--text)", marginTop: 1 });
  const totalSafe = periods.reduce((t, p) => t + num(p.safe), 0);
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        <div>
          <div className="card-title" style={{ marginBottom: 2 }}>Paycheque by paycheque</div>
          <div style={{ fontSize: 12, color: "var(--muted2)" }}>{fmt(totalSafe)} safe to spend from these paycheques, with every bill to {shortDay(end)} covered.</div>
        </div>
        {tightest && (
          <div style={{ flexBasis: "100%", order: 3, fontSize: 12, lineHeight: 1.5, padding: "8px 10px", borderRadius: 8,
            background: num(tightest.balance) < (parseFloat(keepText) || 0) ? "var(--neg-bg)" : "var(--bg)",
            color: num(tightest.balance) < (parseFloat(keepText) || 0) ? "#dc2626" : "var(--muted2)" }}>
            Tightest point in the next 6 months: <strong>{dayLabel(tightest.date)}</strong>, when your balance is expected to be <strong>{fmt(tightest.balance)}</strong>.
            {num(tightest.balance) < (parseFloat(keepText) || 0)
              ? " Until that's covered, nothing before it is safe to spend. Move a payment after a payday or add income to fix it."
              : " Earlier paycheques hold money back for it."}
          </div>
        )}
        <label style={{ fontSize: 11, fontWeight: 600, color: "var(--muted2)", width: 130 }}>Keep at least ({currency})
          <input type="number" min="0" style={{ ...fieldStyle, marginTop: 4, padding: "7px 9px" }} value={keepText} placeholder="0"
            onChange={e => setKeepText(e.target.value)} />
        </label>
      </div>
      {periods.map((p, i) => {
        const safe = num(p.safe);
        return (
          <div key={`${p.date}-${i}`} style={{ padding: "12px 0", borderTop: "1px solid var(--subtle2)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>
                  {p.first ? "Until your next pay" : dayLabel(p.date)}
                </div>
                <div style={small}>
                  {p.first ? `${shortDay(p.date)} – ${shortDay(p.end)}` : <><span style={{ color: "#059669", fontWeight: 700 }}>+{fmt(p.pay)}</span> pay{num(p.in) > 0 ? ` · +${fmt(p.in)} tips and extras` : ""}</>}
                </div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={small}>Safe to spend</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: safe > 0 ? "#059669" : "var(--muted2)", letterSpacing: "-0.3px" }}>{fmt(safe)}</div>
                {p.held_for && <div style={{ ...small, maxWidth: 150 }}>held for {shortDay(p.held_for.date)} ({fmt(p.held_for.balance)})</div>}
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 8 }}>
              <div><div style={small}>{p.first ? "Now" : "After pay"}</div><div style={stat(false)}>{fmt(p.after)}</div></div>
              <div><div style={small}>Lowest · {shortDay(p.lowest_date)}</div><div style={stat(num(p.lowest) < 0)}>{fmt(p.lowest)}</div></div>
              <div><div style={small}>{p.open ? `Left on ${shortDay(p.end)}` : "Left before next pay"}</div><div style={stat(num(p.left) < 0)}>{fmt(p.left)}</div></div>
            </div>
          </div>
        );
      })}
      <div style={{ ...small, marginTop: 4, lineHeight: 1.5 }}>
        Safe to spend looks 6 months ahead, so it's the same whatever dates you pick, and leaves enough for every bill{keepText && parseFloat(keepText) > 0 ? ` and keeps ${currency} ${parseFloat(keepText).toLocaleString()} in the bank` : ""}. Spending more from one paycheque takes from the next.
      </div>
    </div>
  );
}

function Kpi({ label, value, sub }) {
  return (
    <div style={{ flex: "1 1 120px", minWidth: 0 }}>
      <div style={eyebrow}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800, color: "var(--text)", marginTop: 4, letterSpacing: "-0.3px" }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}
