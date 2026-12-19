import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Icon from "../components/Icon";
import { financialPlannerAPI } from "../utils/api";

// The Forecast: the next 12 months, then the next 5 years, in Canada (CAD) and in
// the India account (INR). Built by the server (backend financial_planner/forecast.py)
// from the Planner: flat pay and bills plus the changes the app already knows.
const n = v => parseFloat(v) || 0;
const cad = v => `${n(v) < 0 ? "-" : ""}$${Math.abs(n(v)).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const inr = v => `${n(v) < 0 ? "-" : ""}₹${Math.abs(n(v)).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const compact = (v, sym = "$") => `${v < 0 ? "-" : ""}${sym}${Math.abs(v) >= 100000 ? `${Math.round(Math.abs(v) / 1000)}k` : Math.abs(v) >= 1000 ? `${(Math.abs(v) / 1000).toFixed(1)}k` : Math.round(Math.abs(v))}`;
const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });
const eyebrow = { fontSize: 11, fontWeight: 600, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px" };
const cell = { padding: "7px 10px", textAlign: "right", whiteSpace: "nowrap" };
const MARK_ICON = { debt: "check-circle", ends: "calendar", matures: "coins", trip: "plane" };

function Tile({ label, value, sub, tone }) {
  return (
    <div className="card" style={{ padding: "12px 14px", margin: 0, flex: "1 1 160px" }}>
      <div style={{ fontSize: 12, color: "var(--muted)" }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color: tone === "bad" ? "var(--neg-text)" : tone === "good" ? "var(--pos-text)" : "var(--text)", fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: "var(--muted)" }}>{sub}</div>}
    </div>
  );
}

function BalanceChart({ title, rows, pick, fmt, sym, color }) {
  const data = rows.map(r => ({ label: r.label, v: n(pick(r)) }));
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="card-title" style={{ marginBottom: 10 }}>{title}</div>
      <div style={{ width: "100%", height: 200 }}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 6, right: 10, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border2)" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted2)" }} tickLine={false} axisLine={{ stroke: "var(--border)" }} minTickGap={20} />
            <YAxis tickFormatter={v => compact(v, sym)} tick={{ fontSize: 11, fill: "var(--muted2)" }} tickLine={false} axisLine={false} width={48} />
            <ReferenceLine y={0} stroke="var(--muted)" strokeDasharray="4 3" />
            <Tooltip formatter={v => [fmt(v), "At the end"]}
              contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--text)" }}
              labelStyle={{ color: "var(--muted2)", marginBottom: 2 }} />
            <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: color }} activeDot={{ r: 5 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function HomeAccountCard({ home, onSaved }) {
  const blank = { balance: "", od_limit: "", od_rate: "", transfer_mode: "match", monthly_transfer: "" };
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = () => setForm(home ? { balance: home.balance, od_limit: home.od_limit, od_rate: home.od_rate,
                                      transfer_mode: home.transfer_mode, monthly_transfer: home.monthly_transfer || "" } : blank);
  const save = async () => {
    setBusy(true); setError("");
    try {
      onSaved(await financialPlannerAPI.saveHomeAccount({ ...form, balance_date: new Date().toISOString().slice(0, 10) }));
      setForm(null);
    } catch (e) { setError(e.message || "Couldn't save it."); }
    setBusy(false);
  };
  const remove = async () => {
    if (!window.confirm("Remove the India account from the forecast?")) return;
    setBusy(true);
    try { onSaved(await financialPlannerAPI.deleteHomeAccount()); setForm(null); } catch (e) { setError(e.message || "Couldn't remove it."); }
    setBusy(false);
  };
  const field = (key, label, hint) => (
    <label style={{ display: "block", fontSize: 12, color: "var(--muted)", flex: "1 1 150px" }}>
      {label}
      <input className="input" inputMode="decimal" value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })}
        style={{ display: "block", width: "100%", marginTop: 4, boxSizing: "border-box" }} />
      {hint && <span style={{ fontSize: 11 }}>{hint}</span>}
    </label>
  );
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <div>
          <div style={eyebrow}>India account</div>
          {home ? (
            <div style={{ fontSize: 13, color: "var(--text)", marginTop: 4 }}>
              <b>{inr(home.balance)}</b>{home.balance_date && <span style={{ color: "var(--muted)" }}> on {new Date(`${home.balance_date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>}
              {n(home.od_limit) > 0 && <> · OD limit {inr(home.od_limit)} at {n(home.od_rate)}%</>}
              {" · "}{home.transfer_mode === "fixed" && home.monthly_transfer ? `you send ${inr(home.monthly_transfer)} a month` : "you send what the rupee payments need"}
            </div>
          ) : (
            <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>Add it to see its balance over the coming years.</div>
          )}
        </div>
        {!form && <button className={home ? "btn-secondary" : "btn-primary"} onClick={open} style={{ padding: "6px 14px", fontSize: 12 }}>{home ? "Update" : "Add India account"}</button>}
      </div>
      {form && (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {field("balance", "Balance today (₹)", "Using the OD? Enter it as a minus, e.g. -25000")}
            {field("od_limit", "OD limit (₹)")}
            {field("od_rate", "OD interest (% a year)")}
          </div>
          <div style={{ marginTop: 10, fontSize: 12, color: "var(--muted)" }}>Money you send from Canada</div>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 4, fontSize: 13, color: "var(--text)" }}>
            <label><input type="radio" checked={form.transfer_mode === "match"} onChange={() => setForm({ ...form, transfer_mode: "match" })} /> What the rupee payments need</label>
            <label><input type="radio" checked={form.transfer_mode === "fixed"} onChange={() => setForm({ ...form, transfer_mode: "fixed" })} /> A fixed amount a month</label>
          </div>
          {form.transfer_mode === "fixed" && <div style={{ display: "flex", marginTop: 8 }}>{field("monthly_transfer", "Each month (₹)")}</div>}
          <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 8 }}>
            Your Indian credit card goes in Planner → Debts, with the currency set to ₹; its payments then come out of this account.
          </div>
          {error && <div style={{ fontSize: 12, color: "var(--neg-text)", marginTop: 6 }}>{error}</div>}
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button className="btn-primary" onClick={save} disabled={busy} style={{ padding: "6px 14px", fontSize: 12 }}>{busy ? "Saving…" : "Save"}</button>
            <button className="btn-secondary" onClick={() => setForm(null)} disabled={busy} style={{ padding: "6px 14px", fontSize: 12 }}>Cancel</button>
            {home && <button className="btn-ghost" onClick={remove} disabled={busy} style={{ padding: "6px 10px", fontSize: 12, marginLeft: "auto" }}>Remove</button>}
          </div>
        </div>
      )}
    </div>
  );
}

function Table({ rows, india, open, setOpen, years }) {
  const head = ["", "Pay in", "Bills", "Debt payments", "Savings", "Sent to India", "Bank at end", "Debt left", ...(india ? ["India at end"] : [])];
  return (
    <div className="card" style={{ marginBottom: 14, padding: 0, overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, fontVariantNumeric: "tabular-nums", minWidth: india ? 820 : 720 }}>
        <thead>
          <tr style={{ borderBottom: "1px solid var(--border)" }}>
            {head.map((h, i) => <th key={i} style={{ ...cell, textAlign: i ? "right" : "left", fontSize: 11, fontWeight: 600, color: "var(--muted2)" }}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <FragmentRow key={r.label} r={r} india={india} open={open === r.label} toggle={() => setOpen(open === r.label ? null : r.label)} years={years} cols={head.length} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FragmentRow({ r, india, open, toggle, cols }) {
  const low = n(r.canada_lowest) < 0;
  return (
    <>
      <tr onClick={toggle} style={{ borderBottom: "1px solid var(--border2)", cursor: "pointer" }} aria-expanded={open}>
        <td style={{ ...cell, textAlign: "left", fontWeight: 600, color: "var(--text)" }}>
          <Icon name={open ? "chevron-up" : "chevron-down"} size={12} style={{ marginRight: 4, verticalAlign: -1, color: "var(--muted)" }} />{r.label}
        </td>
        <td style={{ ...cell, color: "var(--pos-text)" }}>{cad(r.income)}</td>
        <td style={cell}>{cad(r.bills)}</td>
        <td style={cell}>{cad(r.debts)}</td>
        <td style={cell}>{cad(r.saving)}</td>
        <td style={{ ...cell, color: "var(--muted)" }}>{cad(r.to_india)}</td>
        <td style={{ ...cell, fontWeight: 700, color: n(r.canada_end) < 0 ? "var(--neg-text)" : "var(--text)" }}>
          {cad(r.canada_end)}{low && <Icon name="warning" size={12} style={{ marginLeft: 4, verticalAlign: -1, color: "var(--warn-text)" }} aria-label="goes below zero" />}
        </td>
        <td style={{ ...cell, color: "var(--muted)" }}>{r.debts_left === null ? "—" : cad(r.debts_left)}</td>
        {india && r.india && <td style={{ ...cell, fontWeight: 700, color: r.india.over_od ? "var(--neg-text)" : "var(--text)" }}>{inr(r.india.end)}</td>}
      </tr>
      {open && (
        <tr style={{ borderBottom: "1px solid var(--border2)", background: "var(--subtle)" }}>
          <td colSpan={cols} style={{ padding: "10px 14px", fontSize: 12, color: "var(--muted)", lineHeight: 1.6 }}>
            {low && <div style={{ color: "var(--warn-text)", fontWeight: 600 }}>The bank balance dips to {cad(r.canada_lowest)} at its lowest.</div>}
            <div><b style={{ color: "var(--text)" }}>Left after everything:</b> {cad(r.net)}</div>
            {r.top_payments?.length > 0 && (
              <div><b style={{ color: "var(--text)" }}>Biggest payments:</b> {r.top_payments.map(t => `${t.label} ${cad(t.amount)}`).join(" · ")}</div>
            )}
            {india && r.india && (
              <div>
                <b style={{ color: "var(--text)" }}>India account:</b> {inr(r.india.start)} → {inr(r.india.end)} · in {inr(r.india.transfers_in)} sent
                {n(r.india.maturities) > 0 && ` + ${inr(r.india.maturities)} payouts`} · out {inr(r.india.payments)}
                {n(r.india.od_interest) > 0 && ` · OD interest ${inr(r.india.od_interest)}`}
                {r.india.over_od && <span style={{ color: "var(--neg-text)", fontWeight: 600 }}> · over the OD limit</span>}
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

export default function Forecast() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [view, setView] = useState("months");
  const [open, setOpen] = useState(null);
  const dark = typeof document !== "undefined" && document.body.classList.contains("dark");
  const blue = dark ? "#3b8eff" : "#0070f3";
  const green = dark ? "#10b981" : "#059669";

  useEffect(() => {
    financialPlannerAPI.getForecast().then(setData).catch(() => setError("Couldn't load the forecast. Try again in a moment."));
  }, []);

  if (error) return <div className="card" style={{ color: "var(--neg-text)", fontSize: 13 }}>{error}</div>;
  if (!data) return <div style={{ color: "var(--muted)", fontSize: 13 }}>Working out the next five years…</div>;

  const rows = (view === "months" ? data.months : data.years).filter(Boolean);
  const india = !!data.home;
  const lastMonth = data.months.filter(Boolean).slice(-1)[0];
  const debtFree = [...data.milestones].reverse().find(m => m.kind === "debt");
  const allPaid = data.years.some(y => y.debts_left !== null && n(y.debts_left) === 0);
  const firstZeroYear = data.years.find(y => y.debts_left !== null && n(y.debts_left) === 0);

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">Forecast</div>
          <div className="page-sub">The next 12 months and 5 years, if your pay and bills stay as they are</div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        {lastMonth && <Tile label={`Bank by ${lastMonth.label}`} value={cad(lastMonth.canada_end)} tone={n(lastMonth.canada_end) < 0 ? "bad" : null} sub="Canadian accounts" />}
        <Tile label="Debt free" value={allPaid && debtFree ? day(debtFree.date) : allPaid && firstZeroYear ? firstZeroYear.label : "Not by " + data.years.slice(-1)[0].label}
          tone={allPaid ? "good" : null} sub={allPaid ? "at the Planner's pace" : `${cad(data.years.slice(-1)[0].debts_left)} left then`} />
        {india && lastMonth?.india && <Tile label={`India by ${lastMonth.label}`} value={inr(lastMonth.india.end)} tone={lastMonth.india.over_od ? "bad" : null}
          sub={n(lastMonth.india.end) < 0 ? "using the OD" : "in the India account"} />}
      </div>

      <HomeAccountCard home={data.home} onSaved={setData} />

      <div style={{ display: "flex", gap: 6, marginBottom: 12 }} role="tablist">
        {[["months", "Next 12 months"], ["years", "Next 5 years"]].map(([id, label]) => (
          <button key={id} role="tab" aria-selected={view === id} className={view === id ? "btn-primary" : "btn-secondary"}
            onClick={() => { setView(id); setOpen(null); }} style={{ padding: "6px 14px", fontSize: 12 }}>{label}</button>
        ))}
      </div>

      <BalanceChart title="Canadian bank balance (end of each period)" rows={rows} pick={r => r.canada_end} fmt={cad} sym="$" color={blue} />
      {india && <BalanceChart title="India account (₹, end of each period)" rows={rows} pick={r => r.india?.end} fmt={inr} sym="₹" color={green} />}

      <Table rows={rows} india={india} open={open} setOpen={setOpen} years={view === "years"} />

      {data.milestones.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="card-title" style={{ marginBottom: 8 }}>Along the way</div>
          {data.milestones.map((m, i) => (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "center", padding: "6px 0", borderTop: i ? "1px solid var(--border2)" : "none", fontSize: 13 }}>
              <span style={{ width: 70, color: "var(--muted)", fontSize: 12, flexShrink: 0 }}>{day(m.date)}</span>
              <Icon name={MARK_ICON[m.kind] || "calendar"} size={14} style={{ color: m.kind === "debt" ? "var(--pos-text)" : "var(--muted)", flexShrink: 0 }} />
              <span style={{ color: "var(--text)" }}>{m.text}</span>
            </div>
          ))}
        </div>
      )}

      <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.5 }}>
        {data.assumptions.map((a, i) => <div key={i}>{a}</div>)}
        <div>Ask Aurora things like "what will I pay in 2028?" or "my India balance in March". General information, not financial advice.</div>
      </div>
    </div>
  );
}
