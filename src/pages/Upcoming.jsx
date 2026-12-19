import { useCallback, useEffect, useState } from "react";
import Icon, { stripEmoji } from "../components/Icon";
import ChecklistConfirmModal from "../components/ChecklistConfirmModal";
import Shortfall from "../components/Shortfall";
import { updatedAgo } from "../components/AvailableBalance";
import { accountsAPI, financialPlannerAPI } from "../utils/api";
import { moneyUnit } from "../utils/money";

// Upcoming: every payment and paycheque from today to the end of the month on one
// list, with the bank balance after each one. It reads the same schedule as Cash
// flow, Before payday and the Planner, and ticking here ticks the Planner too.

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const parse = iso => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
const dayLabel = iso => { const d = parse(iso); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };

function Tick({ row, onTick, busy }) {
  if (!row.item) {
    // Not in this month's checklist (next month's, or no checklist): nothing to tick yet.
    return <span style={{ width: 26, flexShrink: 0 }} />;
  }
  const on = row.ticked || row.item.is_completed;
  return (
    <button onClick={() => onTick(row)} disabled={busy} aria-pressed={on}
      aria-label={on ? `Untick ${stripEmoji(row.label)}` : `Tick ${stripEmoji(row.label)} as paid`}
      style={{ width: 26, height: 26, borderRadius: 13, flexShrink: 0, cursor: "pointer", padding: 0,
               display: "inline-flex", alignItems: "center", justifyContent: "center", touchAction: "manipulation",
               border: on ? "none" : "2px solid var(--border)", background: on ? "#059669" : "transparent", color: "#fff" }}>
      {on && <Icon name="check" size={15} strokeWidth={3} />}
    </button>
  );
}

function Row({ row, fmt, onTick, busy, first }) {
  const amount = parseFloat(row.amount) || 0;
  const pay = row.income;
  const done = row.ticked || row.item?.is_completed;
  const sub = [];
  sub.push(row.no_due_day ? "No set day" : dayLabel(row.date));
  if (row.by_card) sub.push("on a card");
  else if (done) sub.push("paid");
  else if (row.auto) sub.push("auto-debit");
  if (row.estimate) sub.push("estimate");
  if (row.original_currency && row.original_currency !== "CAD" && row.original_amount)
    sub.push(fmt(Math.abs(parseFloat(row.original_amount)), { original_currency: row.original_currency,
                                                              original_amount: Math.abs(parseFloat(row.original_amount)) }));
  if (row.card && row.card.usage_after !== null) {
    sub.push(row.card.usage_before !== null ? `usage ${Math.round(row.card.usage_before)}% → ${Math.round(row.card.usage_after)}%`
                                            : `usage now ${Math.round(row.card.usage_after)}%`);
  }
  if (row.final) sub.push("last payment");
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px",
                  borderTop: first ? "none" : "1px solid var(--border)",
                  background: row.payday ? "rgba(16,185,129,0.10)" : "transparent" }}>
      {pay ? <span style={{ width: 26, display: "inline-flex", justifyContent: "center", color: "#10b981", flexShrink: 0 }}>
               <Icon name="banknote" size={20} /></span>
           : <Tick row={row} onTick={onTick} busy={busy} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: pay ? "#10b981" : done ? "var(--muted)" : "var(--text)",
                      textDecoration: done && !pay ? "line-through" : "none",
                      overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {row.payday ? "Payday" : stripEmoji(row.label)}
        </div>
        <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 1 }}>
          {row.payday ? [dayLabel(row.date), stripEmoji(row.label), row.estimate ? "estimate" : null].filter(Boolean).join(" · ")
                      : sub.join(" · ")}
        </div>
      </div>
      <div style={{ textAlign: "right", flexShrink: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: pay ? "#10b981" : "var(--text)" }}>
          {pay ? "+" : "−"}{fmt(Math.abs(amount))}
        </div>
        {row.balance_after !== null && (
          <div style={{ fontSize: 12, color: parseFloat(row.balance_after) < 0 ? "var(--neg-text)" : "var(--muted)" }}>
            {fmt(parseFloat(row.balance_after))}
          </div>
        )}
      </div>
    </div>
  );
}

// Type in what the bank app shows now: Cash flow, Available now and every
// "balance after" here start from it (less what's ticked after it).
function UpdateBalance({ data, onSaved, open, setOpen }) {
  const main = data.bank_account;
  const banks = data.bank_accounts || [];
  const [pick, setPick] = useState(main?.id || banks.find(b => b.kind === "chequing")?.id || banks[0]?.id || "");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!banks.length) return null;

  async function save() {
    const v = parseFloat(value);
    if (!value.trim() || Number.isNaN(v)) { setErr("Enter the balance your bank app shows."); return; }
    setBusy(true); setErr("");
    try {
      await accountsAPI.update(pick, { current_balance: v.toFixed(2) });
      setOpen(false); setValue("");
      onSaved();
    } catch (e) { setErr(e.message || "Couldn't save."); } finally { setBusy(false); }
  }

  if (!open) {
    return (
      <button className="btn-secondary" onClick={() => setOpen(true)}
        style={{ marginTop: 8, padding: "6px 12px", fontSize: 12, width: "100%" }}>
        {main ? "Update balance" : "Add balance from bank app"}
      </button>
    );
  }
  const field = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 10px",
                  fontSize: 14, color: "var(--text)", fontFamily: "inherit", width: "100%", boxSizing: "border-box" };
  return (
    <div style={{ marginTop: 8 }}>
      {banks.length > 1 && (
        <select value={pick} onChange={e => setPick(Number(e.target.value))} style={{ ...field, marginBottom: 6 }}
          aria-label="Bank account">
          {banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      )}
      <div style={{ display: "flex", gap: 6 }}>
        <button type="button" className={value.startsWith("-") ? "btn-primary" : "btn-secondary"}
          aria-label={value.startsWith("-") ? "Overdrawn: make it a plus number" : "Overdrawn: make it a minus number"}
          onClick={() => setValue(b => b.startsWith("-") ? b.slice(1) : `-${b}`)}
          style={{ padding: "0 12px", fontSize: 16, fontWeight: 800, minWidth: 40 }}>
          {value.startsWith("-") ? "−" : "+"}
        </button>
        <input type="text" inputMode="decimal" autoFocus value={value} placeholder="1250.40" aria-label="Balance now"
          onChange={e => { setValue(e.target.value.replace(/[^0-9.-]/g, "")); setErr(""); }}
          onKeyDown={e => e.key === "Enter" && save()} style={field} />
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
        <button className="btn-primary" disabled={busy} onClick={save} style={{ flex: 1, padding: "7px 12px", fontSize: 12 }}>
          {busy ? "Saving..." : "Save"}</button>
        <button className="btn-secondary" onClick={() => { setOpen(false); setErr(""); }}
          style={{ padding: "7px 12px", fontSize: 12 }}>Cancel</button>
      </div>
      {err && <div style={{ fontSize: 12, color: "var(--neg-text)", marginTop: 4 }}>{err}</div>}
    </div>
  );
}

function Group({ title, right, rows, fmt, onTick, busy }) {
  if (!rows.length) return null;
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 600, color: "var(--muted)",
                    textTransform: "uppercase", letterSpacing: "0.6px", margin: "18px 2px 8px" }}>
        <span>{title}</span><span>{right}</span>
      </div>
      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        {rows.map((r, i) => <Row key={`${r.date}-${r.label}-${i}`} row={r} fmt={fmt} onTick={onTick} busy={busy} first={i === 0} />)}
      </div>
    </>
  );
}

export default function Upcoming({ formatAmount, debts = [], toggleChecklistItem, currency = "CAD", getRate,
                                   onOpen, refreshKey }) {
  const fmt = (v, item) => formatAmount ? formatAmount(parseFloat(v) || 0, item) : `$${(parseFloat(v) || 0).toFixed(2)}`;
  const money = moneyUnit(currency, getRate || (c => (c === "CAD" ? 1 : null)));
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [msg, setMsg] = useState("");
  const [editing, setEditing] = useState(false);       // typing in the bank balance: its box goes full width

  const load = useCallback(() => {
    financialPlannerAPI.getUpcoming().then(d => { setData(d); setErr(""); })
      .catch(e => setErr(e.message || "Couldn't load what's coming up."));
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  async function toggle(item, paid = null) {
    setBusy(true);
    try {
      const res = await toggleChecklistItem(item.id, paid ? money.toCAD(paid) : null, true);
      setMsg(res?.debt_updated ? `Balance updated: ${fmt(res.debt_updated.current_balance)}`
                               : item.is_completed ? "Unticked" : "Marked paid");
      load();
    } catch (e) {
      setMsg(e.message || "Couldn't update it.");
    } finally {
      setBusy(false);
    }
  }

  function onTick(row) {
    const item = row.item;
    if (item.is_completed) { toggle(item); return; }
    // A card or loan payment asks how much was paid, as in the Planner; a bill is just paid.
    if (["debt_min", "debt_extra"].includes(item.category)) { setConfirm(item); return; }
    toggle(item);
  }

  if (err) return <div className="card" style={{ color: "var(--neg-text)" }}>{err}</div>;
  if (!data) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: 60, color: "var(--muted)" }}>
        <Icon name="loader" size={28} className="spin" />
      </div>
    );
  }

  const today = data.today;
  const rows = data.rows;
  const todays = rows.filter(r => r.date <= today);
  const untilPay = rows.filter(r => r.date > today && (!data.payday || r.date <= data.payday));
  const later = rows.filter(r => r.date > today && data.payday && r.date > data.payday);
  const low = parseFloat(data.lowest_before_payday);
  const short = data.first_short;
  const bank = parseFloat(data.bank_now);
  const typedOld = data.bank_account && (Date.now() - new Date(data.bank_account.updated_at).getTime()) > 3 * 86400000;
  const source = data.balance_source === "typed" ? `${data.bank_account ? updatedAgo(data.bank_account.updated_at) : "from your bank app"}, less what's ticked since`
               : data.balance_source === "statement" ? `from the statement of ${data.statement_date || "—"}` : "";
  const sourceWarn = data.balance_source === "statement" || typedOld;

  return (
    <>
      <div style={{ marginBottom: 18 }}>
        <div className="page-title">Upcoming</div>
        <div className="page-sub">Everything due until {dayLabel(data.end)}, in date order</div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
        <div className="card" style={{ padding: "12px 14px", margin: 0, gridColumn: editing ? "1 / -1" : "auto" }}>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>In the bank now</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: bank < 0 ? "var(--neg-text)" : "var(--text)" }}>{fmt(bank)}</div>
          {source && <div style={{ fontSize: 11, color: sourceWarn ? "var(--warn-text)" : "var(--muted)" }}>{source}</div>}
          <UpdateBalance data={data} onSaved={load} open={editing} setOpen={setEditing} />
        </div>
        <div className="card" style={{ padding: "12px 14px", margin: 0 }}>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>Lowest before payday</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: low < 0 ? "var(--neg-text)" : "var(--text)" }}>{fmt(low)}</div>
          <div style={{ fontSize: 11, color: "var(--muted)" }}>on {dayLabel(data.lowest_date)}</div>
        </div>
      </div>

      <div style={{ marginTop: 10, borderRadius: 10, padding: "9px 12px", fontSize: 13, display: "flex", gap: 8, alignItems: "center",
                    background: short ? "rgba(239,68,68,0.14)" : "rgba(16,185,129,0.14)",
                    color: short ? "#ef4444" : "#10b981" }}>
        <Icon name={short ? "warning" : "check-circle"} size={16} />
        <span>{short
          ? `Below $0 on ${dayLabel(short.date)} after ${stripEmoji(short.label)} (${fmt(parseFloat(short.balance))})`
          : data.payday ? `You stay above $0 until payday on ${dayLabel(data.payday)}` : "You stay above $0 this month"}</span>
      </div>

      <div style={{ marginTop: 10 }}><Shortfall onChanged={load} /></div>

      {msg && <div style={{ marginTop: 10, fontSize: 13, color: "var(--muted)" }} role="status">{msg}</div>}

      <Group title="Today" right="Balance after" rows={todays} fmt={fmt} onTick={onTick} busy={busy} />
      <Group title={data.payday ? `Until payday · ${dayLabel(data.payday)}` : "Coming up"}
             right={todays.length ? "" : "Balance after"} rows={untilPay} fmt={fmt} onTick={onTick} busy={busy} />
      <Group title="Later" rows={later} fmt={fmt} onTick={onTick} busy={busy} />
      {rows.length === 0 && (
        <div className="card" style={{ marginTop: 16, color: "var(--muted)", fontSize: 14 }}>
          Nothing due until {dayLabel(data.end)}. Payments you set up in the Planner show here.
        </div>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 18 }}>
        {onOpen && <button className="btn-secondary" style={{ flex: 1, fontSize: 13 }} onClick={() => onOpen("payments")}>
          Planner checklist <Icon name="arrow-right" size={14} /></button>}
        {onOpen && <button className="btn-secondary" style={{ flex: 1, fontSize: 13 }} onClick={() => onOpen("dashboard")}>
          Dashboard <Icon name="arrow-right" size={14} /></button>}
      </div>

      {confirm && (
        <ChecklistConfirmModal
          item={confirm}
          debt={debts.find(d => d.id === confirm.linked_debt)}
          fmt={fmt}
          currency={currency}
          onConfirm={({ paid }) => { const it = confirm; setConfirm(null); toggle(it, paid); }}
          onCancel={() => setConfirm(null)}
        />
      )}
    </>
  );
}
