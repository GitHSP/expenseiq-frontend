import { useCallback, useEffect, useState } from "react";
import Icon, { stripEmoji } from "./Icon";
import ChecklistConfirmModal from "./ChecklistConfirmModal";
import UpdateBalance from "./UpdateBalance";
import { financialPlannerAPI } from "../utils/api";
import { moneyUnit } from "../utils/money";

// Home: what the paycheque is for. In the bank + pay, less the bills before the next
// payday and savings; what's held for bigger bills later; the rest is safe to spend
// (the same figure as at the top of Home). It shows a plan and never changes a payment.

const n = v => Number(v) || 0;
const short = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const muted = { fontSize: 12, color: "var(--muted)" };

function Line({ label, sub, value, strong, color }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "5px 0", alignItems: "baseline" }}>
      <span style={{ minWidth: 0, fontSize: 14, fontWeight: strong ? 700 : 400 }}>
        {label}{sub && <span style={{ ...muted, display: "block", fontWeight: 400 }}>{sub}</span>}
      </span>
      <span style={{ fontSize: 14, fontWeight: strong ? 700 : 600, whiteSpace: "nowrap", color: color || "var(--text)" }}>{value}</span>
    </div>
  );
}

function Payment({ row, fmt, onTick, busy }) {
  const sub = [row.no_due_day ? "No set day" : `Due ${short(row.date)}`];
  if (row.ticked) sub.push("paid");
  else if (row.by_card) sub.push("goes on a card, not from the bank");
  else {
    if (row.better_by) sub.push(`better to pay by ${short(row.better_by)}`);
    if (row.auto) sub.push("auto-debit");
    if (row.estimate) sub.push("estimate");
  }
  const off = row.ticked || row.by_card;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: "1px solid var(--border)" }}>
      {row.item ? (
        <button onClick={() => onTick(row.item)} disabled={busy} aria-pressed={row.ticked}
          aria-label={`${row.ticked ? "Untick" : "Tick"} ${stripEmoji(row.label)}${row.ticked ? "" : " as paid"}`}
          style={{ width: 24, height: 24, borderRadius: 12, flexShrink: 0, cursor: "pointer", padding: 0, display: "inline-flex",
                   alignItems: "center", justifyContent: "center", touchAction: "manipulation", color: "#fff",
                   border: row.ticked ? "none" : "2px solid var(--border)", background: row.ticked ? "#059669" : "transparent" }}>
          {row.ticked && <Icon name="check" size={14} strokeWidth={3} />}
        </button>
      ) : <span style={{ width: 24, flexShrink: 0 }} />}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 14, fontWeight: 500, color: off ? "var(--muted)" : "var(--text)" }}>{stripEmoji(row.label)}</span>
        <span style={{ ...muted, display: "block" }}>{sub.join(" · ")}</span>
      </span>
      <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: "nowrap", color: off ? "var(--muted)" : "var(--text)",
                     textDecoration: row.ticked ? "line-through" : "none" }}>{fmt(n(row.amount))}</span>
    </div>
  );
}

function Step({ title, total, children }) {
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, fontWeight: 700, paddingBottom: 6 }}>
        <span>{title}</span><span style={{ whiteSpace: "nowrap" }}>{total}</span>
      </div>
      {children}
    </div>
  );
}

export function PaydayPlanView({ data, fmt, onTick = () => {}, busy, msg, onOpenPlanner, onBalance = () => {}, startOpen = false }) {
  const [open, setOpen] = useState(startOpen);
  const [typing, setTyping] = useState(false);
  const known = data.balance_source !== "none";
  const safe = n(data.safe), keep = n(data.keep), left = n(data.left);
  const count = data.bills.length + data.savings.length + data.before_payday.length;
  const list = rows => rows.map((r, i) => <Payment key={`${r.date}-${r.label}-${i}`} row={r} fmt={fmt} onTick={onTick} busy={busy} />);

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 16, fontWeight: 700 }}>
        {data.payday ? `Plan for your ${short(data.payday)} paycheque` : `Plan until your ${short(data.until)} paycheque`}
      </div>
      {data.payday && <div style={{ ...muted, marginTop: 2 }}>It has to last until {short(data.until)} ({data.days} days)</div>}

      {data.short && known && (
        <div style={{ display: "flex", gap: 8, marginTop: 12, padding: "10px 12px", borderRadius: 10, fontSize: 13, lineHeight: 1.45,
                      background: "var(--neg-bg)", border: "1px solid var(--neg-border)" }}>
          <Icon name="warning" size={16} color="var(--neg-text)" style={{ flexShrink: 0, marginTop: 1 }} />
          <span><strong style={{ color: "var(--neg-text)" }}>{fmt(n(data.short.amount))} short on {short(data.short.date)}.</strong>
            {" "}The bank doesn't cover everything due by then.</span>
        </div>
      )}

      <div style={{ marginTop: 10 }}>
        {known && (
          <>
            <Line label={data.coming ? "In the bank by then" : "In the bank"} value={fmt(n(data.bank))}
              sub={data.coming && data.bank !== data.bank_today ? `${fmt(n(data.bank_today))} now, less what's due before payday` : null} />
            {data.pays.map((p, i) => <Line key={i} label={stripEmoji(p.label)} sub={p.date !== data.from ? `on ${short(p.date)}` : null}
              value={`+ ${fmt(n(p.amount))}`} color="var(--pos-text)" />)}
          </>
        )}
        <Line label={`Bills before ${short(data.until)}`} value={`− ${fmt(n(data.bills_total))}`} />
        {n(data.savings_total) > 0 && <Line label="Savings" value={`− ${fmt(n(data.savings_total))}`} />}
        {known && keep > 0 && (
          <Line label="Keep for later bills" value={`− ${fmt(keep)}`}
            sub={data.keep_for ? `so the bank stays above zero on ${short(data.keep_for)}` : "so the bank stays above zero"} />
        )}
      </div>

      {known && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, borderTop: "1px solid var(--border)",
                      marginTop: 6, paddingTop: 10 }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>Safe to spend
            {safe > 0 && <span style={{ ...muted, display: "block", fontWeight: 400 }}>about {fmt(n(data.per_day))} a day</span>}
          </span>
          <span style={{ fontSize: 24, fontWeight: 700, color: safe > 0 ? "var(--pos-text)" : "var(--neg-text)" }}>
            {fmt(left < 0 ? 0 : safe)}
          </span>
        </div>
      )}

      {(data.stale || !known) && (
        <div style={{ fontSize: 12, color: "var(--warn-text)", marginTop: 10, lineHeight: 1.45 }}>
          {known ? `This uses your bank statement of ${short(data.statement_date)}. ` : ""}Add your bank balance to see what's safe to spend.
        </div>
      )}
      {(data.hours_say || []).map((h, i) => (
        <div key={i} style={{ ...muted, marginTop: 10, lineHeight: 1.45 }}>
          Your hours make {stripEmoji(h.label)} {fmt(n(h.expected))}, but this plan uses the usual {fmt(n(h.planned))}.
          To use your hours, pick Expected in Planner → Income.
        </div>
      ))}

      <UpdateBalance data={data} open={typing} setOpen={setTyping} onSaved={onBalance} />

      <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
        {count + data.late.length > 0 && (
          <button className="btn-secondary" aria-expanded={open} style={{ padding: "7px 12px", fontSize: 13 }} onClick={() => setOpen(o => !o)}>
            {open ? "Hide payments" : `Show payments (${count + data.late.length})`}
          </button>
        )}
        {onOpenPlanner && <button className="btn-ghost" style={{ padding: "7px 12px", fontSize: 13 }} onClick={onOpenPlanner}>Open Planner</button>}
      </div>
      {msg && <div role="status" style={{ ...muted, marginTop: 8 }}>{msg}</div>}

      {open && (
        <>
          {data.before_payday.length > 0 && (
            <Step title="Due before payday" total={fmt(n(data.bank_today) - n(data.bank))}>{list(data.before_payday)}</Step>
          )}
          {data.bills.length > 0 && <Step title="Bills" total={fmt(n(data.bills_total))}>{list(data.bills)}</Step>}
          {data.savings.length > 0 && <Step title="Savings" total={fmt(n(data.savings_total))}>{list(data.savings)}</Step>}
          {data.late.length > 0 && (
            <Step title="Earlier this month, not ticked" total="">
              <div style={{ ...muted, paddingBottom: 8 }}>Not counted above. If you've paid one, tick it.</div>
              {list(data.late.map(i => ({ date: i.due, label: i.label, amount: i.amount, item: i, ticked: false })))}
            </Step>
          )}
        </>
      )}
    </div>
  );
}

export default function PaydayPlan({ fmt, refreshKey, onOpenPlanner, toggleChecklistItem, onTicked = () => {}, debts = [],
                                     currency = "CAD", getRate, formatAmount }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [msg, setMsg] = useState("");
  const money = moneyUnit(currency, getRate || (c => (c === "CAD" ? 1 : null)));
  const load = useCallback(() => financialPlannerAPI.getPaydayPlan().then(setData).catch(() => setData(null)), []);
  useEffect(() => { load(); }, [load, refreshKey]);
  if (!data || !data.until) return null;

  async function toggle(item, paid = null) {
    setBusy(true);
    try {
      await toggleChecklistItem(item.id, paid ? money.toCAD(paid) : null, true);
      setMsg(item.is_completed ? "Unticked" : "Marked paid");
      onTicked();                        // the balance and safe to spend moved: Home asks again
    } catch (e) {
      setMsg(e.message || "Couldn't update it.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PaydayPlanView data={data} fmt={fmt} busy={busy} msg={msg} onBalance={onTicked} onOpenPlanner={onOpenPlanner}
        onTick={item => (item.is_completed ? toggle(item) : setConfirm(item))} />
      {confirm && (
        <ChecklistConfirmModal item={confirm} debt={debts.find(d => d.id === confirm.linked_debt)} currency={currency}
          fmt={(v, item) => formatAmount(parseFloat(v) || 0, item)}
          onConfirm={({ paid }) => { const it = confirm; setConfirm(null); toggle(it, paid); }}
          onCancel={() => setConfirm(null)} />
      )}
    </>
  );
}
