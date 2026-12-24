import { useEffect, useRef, useState } from "react";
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
const MARK_ICON = { debt: "check-circle", ends: "calendar", matures: "coins", trip: "plane", warn: "warning" };
const ACCOUNT_TYPES = [["savings", "Savings"], ["nre", "NRE savings"], ["nro", "NRO savings"], ["current", "Current"]];
const typeLabel = t => (ACCOUNT_TYPES.find(a => a[0] === t) || [, "Savings"])[1];

function Tile({ label, value, sub, tone }) {
  return (
    <div className="card" style={{ padding: "12px 14px", margin: 0, flex: "1 1 160px" }}>
      <div style={{ fontSize: 12, color: "var(--muted)" }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color: tone === "bad" ? "var(--neg-text)" : tone === "good" ? "var(--pos-text)" : "var(--text)", fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: "var(--muted)" }}>{sub}</div>}
    </div>
  );
}

function BalanceChart({ title, rows, pick, fmt, sym, color, minLine }) {
  const data = rows.map(r => ({ label: r.label, v: n(pick(r)) }));
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="card-title" style={{ marginBottom: 10 }}>{title}</div>
      <div style={{ width: "100%", height: 200 }}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 14, right: 14, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border2)" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted2)" }} tickLine={false} axisLine={{ stroke: "var(--border)" }} minTickGap={20} />
            <YAxis tickFormatter={v => compact(v, sym)} tick={{ fontSize: 11, fill: "var(--muted2)" }} tickLine={false} axisLine={false} width={48} />
            <ReferenceLine y={0} stroke="var(--muted)" strokeDasharray="4 3" />
            {minLine > 0 && <ReferenceLine y={minLine} stroke="var(--warn-text)" strokeDasharray="4 3"
              label={{ value: `Minimum ${fmt(minLine)}`, position: "insideTopLeft", fontSize: 10, fill: "var(--warn-text)" }} />}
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

const money = (v, c) => c === "INR" ? inr(v) : c === "CAD" ? cad(v) : `${c} ${n(v).toLocaleString()}`;

function HomeAccountCard({ home, onSaved }) {
  const [form, setForm] = useState(null);
  const box = useRef(null);
  const editing = !!form;
  // Opening the form brings it to the top of the screen (below the app's header).
  useEffect(() => {
    if (editing) box.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [editing]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const deposits = home?.deposits || [];
  const open = () => setForm(home ? {
    name: home.name, od_against: home.od_against ? String(home.od_against) : "", account_type: home.account_type || "savings", min_balance: n(home.min_balance) ? home.min_balance : "", balance: home.balance, od: n(home.od_used) > 0 || n(home.od_limit) > 0, od_used: n(home.od_used) ? home.od_used : "",
    od_limit: n(home.od_limit) ? home.od_limit : "", od_rate: n(home.od_rate) ? home.od_rate : "",
    transfer_mode: home.transfer_mode, monthly_transfer: home.monthly_transfer || "",
    investments: null,                                   // only sent once you tick or untick one
  } : { name: "India account", od_against: "", account_type: "nre", min_balance: "", balance: "", od: false, od_used: "", od_limit: "", od_rate: "", transfer_mode: "match",
        monthly_transfer: "", investments: null });
  const save = async () => {
    setBusy(true); setError("");
    const { od, investments, ...rest } = form;
    const body = { ...rest, balance_date: new Date().toISOString().slice(0, 10),
                   ...(od ? {} : { od_used: "0", od_limit: "0", od_rate: "0", od_against: "" }) };
    // Untouched: the server keeps its own choice (by default every rupee deposit, new ones included).
    if (investments) body.investments = investments;
    try { onSaved(await financialPlannerAPI.saveHomeAccount(body)); setForm(null); }
    catch (e) { setError(e.message || "Couldn't save it."); }
    setBusy(false);
  };
  const remove = async () => {
    if (!window.confirm(`Remove ${home.name} from the forecast?`)) return;
    setBusy(true);
    try { onSaved(await financialPlannerAPI.deleteHomeAccount()); setForm(null); } catch (e) { setError(e.message || "Couldn't remove it."); }
    setBusy(false);
  };
  const field = (key, label, hint, text) => (
    <label style={{ display: "block", fontSize: 12, color: "var(--muted)", flex: "1 1 150px" }}>
      {label}
      <input className="input" inputMode={text ? "text" : "decimal"} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })}
        style={{ display: "block", width: "100%", marginTop: 4, boxSizing: "border-box" }} />
      {hint && <span style={{ fontSize: 11 }}>{hint}</span>}
    </label>
  );
  const ticked = id => (form.investments || deposits.filter(d => d.linked).map(d => d.id)).includes(id);
  const toggle = id => {
    const now = form.investments || deposits.filter(d => d.linked).map(d => d.id);
    setForm({ ...form, investments: now.includes(id) ? now.filter(x => x !== id) : [...now, id] });
  };
  const linked = deposits.filter(d => d.linked);
  return (
    <div className="card" ref={box} style={{ marginBottom: 14, scrollMarginTop: 84 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={eyebrow}>{home ? home.name : "India account"}</div>
          {home ? (
            <div style={{ fontSize: 13, color: "var(--text)", marginTop: 4, lineHeight: 1.6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, background: "var(--subtle)", color: "var(--muted)", borderRadius: 4, padding: "1px 6px", marginRight: 6 }}>{typeLabel(home.account_type)}</span>
              Balance <b>{inr(home.balance)}</b>
              {n(home.min_balance) > 0 && <span style={{ color: "var(--muted)" }}> · keep {inr(home.min_balance)}</span>}
              {n(home.od_used) > 0 && <> · OD used <b style={{ color: "var(--neg-text)" }}>{inr(home.od_used)}</b></>}
              {n(home.od_limit) > 0 && <> of {inr(home.od_limit)} at {n(home.od_rate)}%</>}
              {home.od_against && <> on {(deposits.find(d => d.id === home.od_against) || {}).name || "an FD"}{home.od_ends && ` until ${new Date(`${home.od_ends}T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" })}`}</>}
              {n(home.od_used) > 0 && <> · net <b>{inr(home.net)}</b></>}
              {home.balance_date && <span style={{ color: "var(--muted)" }}> · on {new Date(`${home.balance_date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>}
              <div style={{ fontSize: 12, color: "var(--muted)" }}>
                {home.transfer_mode === "fixed" && home.monthly_transfer ? `You send ${inr(home.monthly_transfer)} a month` : "You send what the rupee payments need"}
                {linked.length > 0 && ` · paying in: ${linked.map(d => `${d.name} (${d.type})`).join(", ")}`}
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>Add it to see its balance over the coming years.</div>
          )}
        </div>
        {!form && <button className={home ? "btn-secondary" : "btn-primary"} onClick={open} style={{ padding: "6px 14px", fontSize: 12, flexShrink: 0 }}>{home ? "Update" : "Add India account"}</button>}
      </div>
      {form && (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {field("name", "Account name", "e.g. Savings account in India", true)}
            <label style={{ display: "block", fontSize: 12, color: "var(--muted)", flex: "1 1 150px" }}>
              Account type
              <select className="input" value={form.account_type} onChange={e => setForm({ ...form, account_type: e.target.value })}
                style={{ display: "block", width: "100%", marginTop: 4, boxSizing: "border-box" }}>
                {ACCOUNT_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
            {field("balance", "Balance today (₹)", "What's in the account, before the OD")}
            {field("min_balance", "Minimum balance (₹)", "The bank's minimum, e.g. 15000")}
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, fontSize: 13, color: "var(--text)" }}>
            <input type="checkbox" checked={form.od} onChange={e => setForm({ ...form, od: e.target.checked })} /> I've availed an OD (overdraft) on it
          </label>
          {form.od && (() => {
            const fds = deposits.filter(d => d.type === "FD");
            const fd = fds.find(d => String(d.id) === String(form.od_against));
            return (
              <div style={{ marginTop: 8 }}>
                <label style={{ display: "block", fontSize: 12, color: "var(--muted)" }}>
                  Taken against
                  <select className="input" value={form.od_against} onChange={e => setForm({ ...form, od_against: e.target.value })}
                    style={{ display: "block", width: "100%", marginTop: 4, boxSizing: "border-box" }}>
                    <option value="">Not against a deposit</option>
                    {fds.map(d => <option key={d.id} value={d.id}>FD · {d.name}{d.maturity_date ? ` (matures ${new Date(`${d.maturity_date}T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" })})` : ""}</option>)}
                  </select>
                  <span style={{ fontSize: 11 }}>
                    {fds.length === 0 ? "Add the FD on the Invest page (currency ₹) to pick it here."
                      : fd ? "When it matures, the payout clears what you've used and the OD closes. Banks usually lend up to about 90% of the FD, at its rate plus 1–2%."
                      : "An OD on an FD ends when the FD matures."}
                  </span>
                </label>
              </div>
            );
          })()}
          {form.od && (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
              {field("od_used", "OD used now (₹)", "How much you've drawn")}
              {field("od_limit", "OD limit (₹)")}
              {field("od_rate", "OD interest (% a year)")}
            </div>
          )}
          <div style={{ marginTop: 12, fontSize: 12, color: "var(--muted)" }}>Deposits that pay out into this account</div>
          {deposits.length === 0 ? (
            <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
              {home ? "No RDs, FDs, chits or policies yet. Add them on the Invest page and they'll show here." : "Save first, then pick your RDs and FDs from the Invest page here."}
            </div>
          ) : (
            <div style={{ marginTop: 4 }}>
              {deposits.map(d => (
                <label key={d.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "4px 0", fontSize: 13, color: "var(--text)" }}>
                  <input type="checkbox" checked={ticked(d.id)} onChange={() => toggle(d.id)} />
                  <span style={{ fontSize: 10, fontWeight: 700, background: "var(--subtle)", color: "var(--muted)", borderRadius: 4, padding: "1px 5px" }}>{d.type}</span>
                  <span>{d.name}</span>
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>
                    {d.matured ? "matured" : [d.maturity && money(d.maturity, d.currency), d.maturity_date && `on ${new Date(`${d.maturity_date}T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" })}`].filter(Boolean).join(" ")}
                  </span>
                </label>
              ))}
            </div>
          )}
          <div style={{ marginTop: 12, fontSize: 12, color: "var(--muted)" }}>Money you send from Canada</div>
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

// One card per month or year: the bank at the end up top, the rest in a grid that wraps,
// so nothing runs off a phone screen. Tap it for the details.
function Periods({ rows, india, open, setOpen }) {
  return (
    <div style={{ marginBottom: 14, WebkitTextSizeAdjust: "100%", textSizeAdjust: "100%" }}>
      {rows.map(r => <Period key={r.label} r={r} india={india} open={open === r.label}
                             toggle={() => setOpen(open === r.label ? null : r.label)} />)}
    </div>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 11, color: "var(--muted2)" }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: tone || "var(--text)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{value}</div>
    </div>
  );
}

function Period({ r, india, open, toggle }) {
  const low = n(r.canada_lowest) < 0;
  const line = { fontSize: 12, color: "var(--muted)", lineHeight: 1.55, overflowWrap: "anywhere" };
  return (
    <div className="card" style={{ margin: "0 0 8px", padding: "12px 14px" }}>
      <button onClick={toggle} aria-expanded={open}
        style={{ all: "unset", cursor: "pointer", display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", gap: 10, boxSizing: "border-box" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 14, color: "var(--text)" }}>
          <Icon name={open ? "chevron-up" : "chevron-down"} size={14} style={{ color: "var(--muted)" }} />{r.label}
          {(low || (india && r.india?.below_min)) && <Icon name="warning" size={13} style={{ color: "var(--warn-text)" }} aria-label={low ? "dips below zero" : "India account below its minimum"} />}
        </span>
        <span style={{ textAlign: "right" }}>
          <span style={{ fontSize: 11, color: "var(--muted2)", marginRight: 6 }}>Bank at end</span>
          <b style={{ fontSize: 15, color: n(r.canada_end) < 0 ? "var(--neg-text)" : "var(--text)", fontVariantNumeric: "tabular-nums" }}>{cad(r.canada_end)}</b>
        </span>
      </button>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(92px, 1fr))", gap: "8px 12px", marginTop: 10 }}>
        <Stat label="Pay in" value={cad(r.income)} tone="var(--pos-text)" />
        <Stat label="Bills" value={cad(r.bills)} />
        <Stat label="Debt payments" value={cad(r.debts)} />
        <Stat label="Savings" value={cad(r.saving)} />
        {n(r.to_india) > 0 && <Stat label="Sent to India" value={cad(r.to_india)} />}
        <Stat label="Debt left" value={r.debts_left === null ? "—" : cad(r.debts_left)} />
        {india && r.india && <Stat label="India at end" value={inr(r.india.end)} tone={r.india.over_od ? "var(--neg-text)" : r.india.below_min ? "var(--warn-text)" : null} />}
      </div>
      {open && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--border2)" }}>
          {low && <div style={{ ...line, color: "var(--warn-text)", fontWeight: 600 }}>The bank balance dips to {cad(r.canada_lowest)} at its lowest.</div>}
          <div style={line}><b style={{ color: "var(--text)" }}>Left after everything:</b> {cad(r.net)}</div>
          {r.top_payments?.length > 0 && (
            <div style={{ marginTop: 6 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", marginBottom: 2 }}>Biggest payments</div>
              {r.top_payments.map(t => (
                <div key={t.label} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12, color: "var(--muted)", padding: "2px 0" }}>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.label}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>{cad(t.amount)}</span>
                </div>
              ))}
            </div>
          )}
          {india && r.india && (
            <div style={{ ...line, marginTop: 6 }}>
              <b style={{ color: "var(--text)" }}>India account:</b> {inr(r.india.start)} → {inr(r.india.end)} · in {inr(r.india.transfers_in)} sent
              {n(r.india.maturities) > 0 && ` + ${inr(r.india.maturities)} payouts`} · out {inr(r.india.payments)}
              {n(r.india.od_interest) > 0 && ` · OD interest ${inr(r.india.od_interest)}`}
              {r.india.over_od && <span style={{ color: "var(--neg-text)", fontWeight: 600 }}> · over the OD limit</span>}
              {!r.india.over_od && r.india.below_min && <span style={{ color: "var(--warn-text)", fontWeight: 600 }}> · below the minimum balance</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function Forecast({ refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [view, setView] = useState("months");
  const [open, setOpen] = useState(null);
  const dark = typeof document !== "undefined" && document.body.classList.contains("dark");
  const blue = dark ? "#3b8eff" : "#0070f3";
  const green = dark ? "#10b981" : "#059669";

  useEffect(() => {
    financialPlannerAPI.getForecast().then(setData).catch(() => setError("Couldn't load the forecast. Try again in a moment."));
  }, [refreshKey]);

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
        {india && lastMonth?.india && <Tile label={`${data.home.name} by ${lastMonth.label}`} value={inr(lastMonth.india.end)} tone={lastMonth.india.over_od ? "bad" : null}
          sub={n(lastMonth.india.end) < 0 ? "using the OD" : `in ${data.home.name}`} />}
      </div>

      <HomeAccountCard home={data.home} onSaved={setData} />

      <div style={{ display: "flex", gap: 6, marginBottom: 12 }} role="tablist">
        {[["months", "Next 12 months"], ["years", "Next 5 years"]].map(([id, label]) => (
          <button key={id} role="tab" aria-selected={view === id} className={view === id ? "btn-primary" : "btn-secondary"}
            onClick={() => { setView(id); setOpen(null); }} style={{ padding: "6px 14px", fontSize: 12 }}>{label}</button>
        ))}
      </div>

      <BalanceChart title="Canadian bank balance (end of each period)" rows={rows} pick={r => r.canada_end} fmt={cad} sym="$" color={blue} />
      {india && <BalanceChart title={`${data.home?.name || "India account"} (₹, end of each period)`} rows={rows} pick={r => r.india?.end} fmt={inr} sym="₹" color={green} minLine={n(data.home.min_balance)} />}

      <Periods rows={rows} india={india} open={open} setOpen={setOpen} />

      {data.milestones.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="card-title" style={{ marginBottom: 8 }}>Along the way</div>
          {data.milestones.map((m, i) => (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 0", borderTop: i ? "1px solid var(--border2)" : "none", fontSize: 13 }}>
              <Icon name={MARK_ICON[m.kind] || "calendar"} size={15} style={{ color: m.kind === "debt" ? "var(--pos-text)" : m.kind === "warn" ? "var(--warn-text)" : "var(--muted)", flexShrink: 0, marginTop: 2 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ color: "var(--text)", overflowWrap: "anywhere" }}>{m.text}</div>
                <div style={{ fontSize: 12, color: "var(--muted)", fontVariantNumeric: "tabular-nums" }}>
                  {day(m.date)}
                  {m.bank != null && <> · you'd have <b style={{ color: n(m.bank) < 0 ? "var(--neg-text)" : "var(--text)" }}>{cad(m.bank)}</b> in the bank</>}
                  {m.india != null && <> · <b style={{ color: n(m.india) < 0 ? "var(--neg-text)" : "var(--text)" }}>{inr(m.india)}</b> in {india ? data.home.name : "India"}</>}
                </div>
              </div>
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
