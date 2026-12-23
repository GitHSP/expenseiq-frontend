import { useState } from "react";
import Icon, { IconLabel } from "./Icon";
import UnitSelect from "./UnitSelect";
import { moneyUnit } from "../utils/money";

// Payments and income that repeat every month. Each month's checklist is
// built from this list plus the user's debts (the backend handles that), so
// this tab is where permanent changes — a rent increase, a new bill — go.

export const RECURRING_CATEGORIES = {
  fixed_expense: { label: "Fixed Expense", icon: "house",       color: "var(--accent-text)" },
  auto_debit:    { label: "Auto Debit",    icon: "warning",     color: "#d97706" },
  transfer:      { label: "Transfer",      icon: "exchange",    color: "#7c3aed" },
  temp_payment:  { label: "Temporary",     icon: "timer",       color: "#0891b2" },
  income:        { label: "Income",        icon: "banknote",    color: "#059669" },
};

const EMPTY_FORM = {
  label: "", amount: "", due_day: "", category: "fixed_expense",
  frequency: "monthly", anchor_date: "", average_from: "", debt: "", is_auto_debit: false, paid_by_card: false, ends_on: "", notes: "",
};

export const FREQUENCIES = {
  monthly:  "Monthly",
  biweekly: "Every 2 weeks",
  weekly:   "Weekly",
  varies:   "Varies (estimate)",
  quarterly: "Every 3 months",
  halfyear:  "Every 6 months",
  yearly:    "Yearly",
};
// Paid only some months: every 3, 6 or 12 months from the first payment.
const MONTH_STEP = { quarterly: 3, halfyear: 6, yearly: 12 };
const dueThisMonth = (r, y, m) => {
  const a = parseDay(r.anchor_date);
  if (!a) return false;
  const gap = (y - a.getFullYear()) * 12 + m - a.getMonth();
  return gap >= 0 && gap % MONTH_STEP[r.frequency] === 0;
};

const STEP_DAYS = { weekly: 7, biweekly: 14 };
const DAY_MS = 86400000;

function parseDay(iso) {
  const [y, m, d] = String(iso || "").split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
}

// Paydays in a month for a weekly/biweekly item, counted from its anchor
// date (same rule the backend uses to build the plan).
function paydaysIn(item, year, month) {
  const step = STEP_DAYS[item.frequency];
  const anchor = parseDay(item.anchor_date);
  if (!step || !anchor) return [];
  const first = new Date(year, month, 1), last = new Date(year, month + 1, 0);
  const gap = Math.round((first - anchor) / DAY_MS);
  let d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + Math.ceil(gap / step) * step);
  const out = [];
  while (d <= last) {
    out.push(d);
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + step);
  }
  return out;
}

function nextPayday(item) {
  const step = STEP_DAYS[item.frequency];
  const anchor = parseDay(item.anchor_date);
  if (!step || !anchor) return null;
  const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const gap = Math.round((today - anchor) / DAY_MS);
  return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + Math.max(0, Math.ceil(gap / step)) * step);
}

const shortDate = d => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

const inputStyle = {
  width: "100%", background: "var(--card)", border: "1px solid var(--border)",
  borderRadius: 8, padding: "10px 12px", color: "var(--text)", fontSize: 13,
  fontFamily: "inherit", fontWeight: 500, outline: "none", boxSizing: "border-box",
};

const labelStyle = {
  display: "block", fontSize: 11, color: "var(--muted2)", fontWeight: 600,
  textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: 5,
};

const iconBtn = {
  background: "transparent", border: "1px solid var(--border)", borderRadius: 6,
  padding: "5px 7px", cursor: "pointer", color: "var(--muted)",
  display: "inline-flex", alignItems: "center",
};

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export default function RecurringTab({
  recurring, debts, emergencyFund,
  addRecurring, updateRecurring, deleteRecurring,
  fmt, showMsg, unit = "CAD", setUnit = () => {}, getRate = c => (c === "CAD" ? 1 : null),
}) {
  const money = moneyUnit(unit, getRate);
  const [form,      setForm]      = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [showForm,  setShowForm]  = useState(false);
  const [saving,    setSaving]    = useState(false);

  const num = v => parseFloat(v) || 0;
  const now = new Date();
  // What an item comes to this month: per pay × paydays for weekly/biweekly.
  // (income planned from hours: the server's figure, see PayHours).
  const monthly = r => r.expected_this_month ? num(r.expected_this_month) : STEP_DAYS[r.frequency]
    ? num(r.amount) * paydaysIn(r, now.getFullYear(), now.getMonth()).length
    : MONTH_STEP[r.frequency] ? (dueThisMonth(r, now.getFullYear(), now.getMonth()) ? num(r.amount) : 0)
    : num(r.amount);
  const active  = recurring.filter(r => r.is_active);
  const activeDebts = debts.filter(d => d.is_active && num(d.current_balance) > 0);
  // A recurring payment linked to a debt *is* that debt's payment (counted once, under debts).
  const debtOf  = r => r.category !== "income" && r.debt ? activeDebts.find(d => d.id === r.debt) : null;
  const paysDebt = active.filter(debtOf);
  const income  = active.filter(r => r.category === "income").reduce((s, r) => s + monthly(r), 0);
  const outgoing= active.filter(r => r.category !== "income" && !debtOf(r)).reduce((s, r) => s + monthly(r), 0);
  const debtPayments = activeDebts.filter(d => !paysDebt.some(r => r.debt === d.id))
    .reduce((s, d) => s + Math.min(num(d.minimum_payment), num(d.current_balance)), 0)
    + paysDebt.reduce((s, r) => s + Math.min(monthly(r), num(debtOf(r).current_balance)), 0);
  const savings     = emergencyFund && !emergencyFund.is_funded ? num(emergencyFund.monthly_contribution) : 0;
  const leftOver    = income - outgoing - debtPayments - savings;
  // An average month (26 paydays a year for every 2 weeks), as Analytics counts it.
  const PER_MONTH = { weekly: 52 / 12, biweekly: 26 / 12 };
  const avg = r => num(r.amount) * (PER_MONTH[r.frequency] || 1);
  const avgLeft = active.filter(r => r.category === "income").reduce((s, r) => s + avg(r), 0)
    - active.filter(r => r.category !== "income" && !debtOf(r)).reduce((s, r) => s + avg(r), 0)
    - activeDebts.filter(d => !paysDebt.some(r => r.debt === d.id)).reduce((s, d) => s + Math.min(num(d.minimum_payment), num(d.current_balance)), 0)
    - paysDebt.reduce((s, r) => s + Math.min(avg(r), num(debtOf(r).current_balance)), 0)
    - savings;
  // Where the extra goes: the first debt in the payoff order. With the user's own
  // order that can be a 0% debt (a friend's loan); otherwise 0% debts are skipped.
  const ownOrder    = activeDebts.some(d => d.priority !== null && d.priority !== undefined);
  const target      = [...activeDebts]
    .filter(d => ownOrder || num(d.annual_interest_rate) > 0)
    .sort((a, b) => a.avalanche_order - b.avalanche_order)[0];

  function openAdd(category = "fixed_expense") {
    setForm({ ...EMPTY_FORM, category });
    setEditingId(null);
    setShowForm(true);
  }

  function openEdit(item) {
    setForm({
      label:         item.label,
      amount:        money.fromItem(item),
      due_day:       item.due_day ?? "",
      category:      item.category,
      frequency:     item.frequency || "monthly",
      anchor_date:   item.anchor_date || "",
      average_from:  item.average_from || "",
      debt:          item.debt ?? "",
      is_auto_debit: item.is_auto_debit,
      paid_by_card:  item.paid_by_card,
      ends_on:       item.ends_on || "",
      notes:         item.notes || "",
    });
    setEditingId(item.id);
    setShowForm(true);
  }

  async function handleSave() {
    if (!form.label.trim() || !form.amount || isNaN(num(form.amount))) {
      showMsg("Please enter a name and amount"); return;
    }
    const byPayday = !!STEP_DAYS[form.frequency];
    const skipsMonths = !!MONTH_STEP[form.frequency];
    if (skipsMonths && !form.anchor_date) {
      showMsg("Pick the date of the first payment"); return;
    }
    if (byPayday && !form.anchor_date) {
      showMsg(form.category === "income" ? "Pick one recent payday so the next ones can be worked out" : "Pick the date of the first payment"); return;
    }
    const data = {
      label:         form.label.trim(),
      amount:        money.toCAD(form.amount).toFixed(2),
      ...money.original(form.amount),
      due_day:       byPayday || form.due_day === "" ? (skipsMonths ? parseInt(form.anchor_date.slice(8, 10), 10) : null) : parseInt(form.due_day, 10),
      category:      form.category,
      frequency:     form.frequency,
      anchor_date:   byPayday || skipsMonths ? form.anchor_date : null,
      average_from:  form.average_from.trim(),
      debt:          form.category !== "income" && form.debt ? parseInt(form.debt, 10) : null,
      is_auto_debit: form.category === "auto_debit" || form.is_auto_debit,
      paid_by_card:  form.category !== "income" && form.paid_by_card,
      ends_on:       form.ends_on || null,
      notes:         form.notes,
    };
    setSaving(true);
    try {
      if (editingId) {
        await updateRecurring(editingId, data);
        showMsg("Updated — this month's checklist is synced");
      } else {
        await addRecurring(data);
        showMsg("Added — it'll appear every month");
      }
      setShowForm(false);
    } catch (err) {
      showMsg(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePause(item) {
    try {
      await updateRecurring(item.id, { is_active: !item.is_active });
      showMsg(item.is_active ? `Paused ${item.label}` : `Resumed ${item.label}`);
    } catch (err) {
      showMsg(err.message || "Failed to update");
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete "${item.label}" permanently?\n\nIt will stop appearing in future months. To skip it temporarily, pause it instead.`)) return;
    try {
      await deleteRecurring(item.id);
      showMsg(`Deleted ${item.label}`);
    } catch (err) {
      showMsg(err.message || "Failed to delete");
    }
  }

  const byDueDay = (a, b) => (a.due_day ?? 99) - (b.due_day ?? 99) || a.label.localeCompare(b.label);
  const groups = [
    { title: "Income",   items: recurring.filter(r => r.category === "income").sort(byDueDay) },
    { title: "Payments", items: recurring.filter(r => r.category !== "income").sort(byDueDay) },
  ];

  const summary = [
    { label: "Monthly Income",     value: fmt(income),       sub: `${active.filter(r => r.category === "income").length} sources`, color: "#059669" },
    { label: "Recurring Payments", value: fmt(outgoing),     sub: `${active.filter(r => r.category !== "income").length} payments`, color: "var(--accent-text)" },
    { label: "Debt Payments",      value: fmt(debtPayments), sub: `${activeDebts.length} debts${savings ? ` + ${fmt(savings)} savings` : ""}`, color: "var(--text)" },
    {
      label: "Left over this month",
      value: fmt(leftOver),
      sub:   (leftOver > 0 && target ? `Extra to ${target.name}` : leftOver < 0 ? "Payments exceed income" : "Nothing left over")
             + (Math.abs(avgLeft - leftOver) >= 1 ? ` · about ${fmt(avgLeft)} in an average month` : ""),
      color: leftOver >= 0 ? "#10b981" : "#f43f5e",
    },
  ];

  return (
    <>
      {/* ── Monthly totals ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginBottom: 16 }}>
        {summary.map(s => (
          <div key={s.label} className="card" style={{ padding: "14px 16px", marginBottom: 0 }}>
            <div style={{ fontSize: 10, color: "var(--muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 6 }}>{s.label}</div>
            <div style={{ fontWeight: 800, fontSize: 18, color: s.color, letterSpacing: "-0.5px" }}>{s.value}</div>
            <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{s.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
        <div style={{ fontSize: 13, color: "var(--muted)" }}>
          Payments here build each month's checklist; income counts toward the totals only.
        </div>
        <button className="btn-primary" onClick={() => openAdd()} style={{ padding: "9px 20px", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Icon name="plus" size={14} /> Add Recurring
        </button>
      </div>

      {/* ── Add / edit form ── */}
      {showForm && (
        <div className="card" style={{ marginBottom: 16, border: "1.5px solid var(--accent)" }}>
          <div className="card-title" style={{ marginBottom: 14 }}>
            {editingId ? "Edit Recurring Item" : "New Recurring Item"}
          </div>
          <div className="form-grid-2">
            <div className="form-group">
              <label style={labelStyle}>Name *</label>
              <input style={inputStyle} placeholder="e.g. Rent" value={form.label}
                onChange={e => setForm(p => ({ ...p, label: e.target.value }))} />
            </div>
            <div className="form-group">
              <label style={labelStyle}>
                {STEP_DAYS[form.frequency] ? "Amount per pay *" : form.frequency === "varies" ? "Amount per month (estimate) *" : "Amount per month *"}
              </label>
              <input style={inputStyle} type="number" inputMode="decimal" placeholder="0.00" value={form.amount}
                onChange={e => setForm(p => ({ ...p, amount: e.target.value }))} />
              <UnitSelect unit={money.unit} onChange={setUnit} getRate={getRate} style={{ marginTop: 6 }} />
            </div>
            <div className="form-group">
              <label style={labelStyle}>Type</label>
              <select style={inputStyle} value={form.category}
                onChange={e => setForm(p => ({ ...p, category: e.target.value }))}>
                {Object.entries(RECURRING_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            {form.category !== "income" && debts.some(d => d.is_active) && (
              <div className="form-group">
                <label style={labelStyle}>Pays this debt</label>
                <select style={inputStyle} value={form.debt}
                  onChange={e => setForm(p => ({ ...p, debt: e.target.value }))}>
                  <option value="">None</option>
                  {debts.filter(d => d.is_active).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
                <div style={{ fontSize: 11, color: "var(--faint2)", marginTop: 4 }}>
                  E.g. a loan EMI: ticking it lowers the debt, and it replaces the debt's own payment so nothing is counted twice.
                </div>
              </div>
            )}
            <div className="form-group">
              <label style={labelStyle}>How often</label>
              <select style={inputStyle} value={form.frequency}
                onChange={e => setForm(p => ({ ...p, frequency: e.target.value }))}>
                {Object.entries(FREQUENCIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            {STEP_DAYS[form.frequency] || MONTH_STEP[form.frequency] ? (
              <div className="form-group">
                <label style={labelStyle}>{form.category === "income" && STEP_DAYS[form.frequency] ? "A recent payday *" : "First payment *"}</label>
                <input style={inputStyle} type="date" value={form.anchor_date}
                  onChange={e => setForm(p => ({ ...p, anchor_date: e.target.value }))} />
              </div>
            ) : (
              <div className="form-group">
                <label style={labelStyle}>{form.category === "income" ? "Day received (1–31)" : "Due day (1–31)"}</label>
                <input style={inputStyle} type="number" min={1} max={31} placeholder="Optional" value={form.due_day}
                  onChange={e => setForm(p => ({ ...p, due_day: e.target.value }))} />
              </div>
            )}
          </div>
          <div className="form-group">
            <label style={labelStyle}>{form.category === "income" ? "Use my average pay (optional)" : "Use my average for this bill (optional)"}</label>
            <input style={inputStyle}
              placeholder={form.category === "income" ? "A word from the deposit on your statement, e.g. PAYROLL or the employer's name" : "A word from the bill on your statement, e.g. the company's name"}
              value={form.average_from} onChange={e => setForm(p => ({ ...p, average_from: e.target.value }))} />
            <div style={{ fontSize: 11, color: "var(--faint2)", marginTop: 4 }}>
              {form.category === "income"
                ? "For pay that changes every time: the amount becomes the average of your last 4 matching deposits, and updates whenever you upload statements."
                : "For bills that change every month: the amount becomes the average of your last 4 matching payments, and updates whenever you upload statements. A shared bill uses your share."}
            </div>
          </div>
          <div className="form-group">
            <label style={labelStyle}>Last payment (optional)</label>
            <input style={inputStyle} type="date" value={form.ends_on}
              onChange={e => setForm(p => ({ ...p, ends_on: e.target.value }))} />
            <div style={{ fontSize: 11, color: "var(--faint2)", marginTop: 4 }}>
              For something that stops, like a subscription or a set number of EMIs. Nothing is planned after this date.
              A payment linked to an RD, chit or policy stops after its last payment on its own.
            </div>
          </div>
          <div className="form-group">
            <label style={labelStyle}>Notes</label>
            <input style={inputStyle} placeholder="e.g. Pay by 26th to be safe" value={form.notes}
              onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} />
          </div>
          {form.category !== "auto_debit" && form.category !== "income" && (
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginBottom: 12, cursor: "pointer" }}>
              <input type="checkbox" checked={form.is_auto_debit}
                onChange={e => setForm(p => ({ ...p, is_auto_debit: e.target.checked }))} />
              Withdrawn automatically (auto debit)
            </label>
          )}
          {form.category !== "income" && (
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginBottom: 12, cursor: "pointer" }}>
              <input type="checkbox" checked={form.paid_by_card}
                onChange={e => setForm(p => ({ ...p, paid_by_card: e.target.checked }))} />
              Paid by credit card (doesn't leave my bank on this date)
            </label>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn-primary" onClick={handleSave} disabled={saving} style={{ flex: 1 }}>
              {saving ? "Saving..." : editingId ? "Save Changes" : "Add"}
            </button>
            <button className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </div>
      )}

      {/* ── Lists ── */}
      {recurring.length === 0 && !showForm ? (
        <div className="empty-state">
          <div className="empty-icon"><Icon name="refresh" size={40} strokeWidth={1.5} /></div>
          <div style={{ fontWeight: 600, color: "var(--faint)", fontSize: 15, marginBottom: 6 }}>No recurring payments yet</div>
          <div style={{ fontSize: 13, color: "var(--faint)" }}>Add rent, bills and income once — they'll show up every month.</div>
        </div>
      ) : groups.map(group => group.items.length > 0 && (
        <div key={group.title} className="card" style={{ padding: 0, overflow: "hidden", marginBottom: 14 }}>
          <div style={{ padding: "12px 18px", borderBottom: "1px solid var(--subtle2)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: "var(--text)" }}>{group.title}</div>
            <div style={{ fontWeight: 700, fontSize: 13, color: group.title === "Income" ? "#059669" : "var(--text)" }}>
              {fmt(group.items.filter(r => r.is_active).reduce((s, r) => s + monthly(r), 0))} this month
            </div>
          </div>
          {group.items.map((item, idx) => {
            const cat = RECURRING_CATEGORIES[item.category] || RECURRING_CATEGORIES.fixed_expense;
            return (
              <div key={item.id} style={{
                display: "flex", alignItems: "center", gap: 12, padding: "12px 18px",
                borderBottom: idx < group.items.length - 1 ? "1px solid var(--subtle2)" : "none",
                opacity: item.is_active ? 1 : 0.5,
              }}>
                <span style={{
                  width: 32, height: 32, borderRadius: 10, background: `${cat.color}1a`, color: cat.color,
                  display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                }}>
                  <Icon name={cat.icon} size={16} />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    {item.label}
                    {item.is_auto_debit && item.category !== "auto_debit" && (
                      <IconLabel name="warning" size={10} gap={3} color="#d97706" style={{ fontSize: 10, color: "#d97706", fontWeight: 700 }}>AUTO</IconLabel>
                    )}
                    {!item.is_active && (
                      <span style={{ fontSize: 10, fontWeight: 700, color: "var(--muted)", background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 4, padding: "0 5px" }}>PAUSED</span>
                    )}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--faint2)", marginTop: 2 }}>
                    {cat.label}
                    {debtOf(item) ? ` · pays ${debtOf(item).name}` : item.debt && item.category !== "income" ? " · debt paid off" : ""}
                    {STEP_DAYS[item.frequency]
                      ? ` · ${FREQUENCIES[item.frequency]}${nextPayday(item) ? ` · next ${shortDate(nextPayday(item))}` : ""}`
                      : item.frequency === "varies" ? " · Varies · estimate"
                      : MONTH_STEP[item.frequency] ? ` · ${FREQUENCIES[item.frequency]}${item.anchor_date ? ` from ${shortDate(parseDay(item.anchor_date))}` : ""}`
                      : item.due_day ? ` · ${item.category === "income" ? "Received" : "Due"} ${ordinal(item.due_day)}` : ""}
                    {item.average_from ? (item.average_of
                      ? ` · average of last ${item.average_of} ${item.category === "income" ? (item.average_of === 1 ? "pay" : "pays") : (item.average_of === 1 ? "payment" : "payments")}`
                      : ` · nothing matching "${item.average_from}" yet`) : ""}
                    {item.paid_by_card ? " · on a card" : ""}
                    {item.last_payment ? ` · ${item.last_payment < new Date().toISOString().slice(0, 10) ? "ended" : "last payment"} ${new Date(`${item.last_payment}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}
                    {item.notes ? ` · ${item.notes}` : ""}
                  </div>
                </div>
                <div style={{ fontWeight: 700, fontSize: 14, color: item.category === "income" ? "#059669" : "var(--text)", flexShrink: 0 }}>
                  {fmt(item.amount, item)}
                  {item.expected_this_month && <div style={{ fontSize: 11, fontWeight: 500, color: "var(--muted)", textAlign: "right" }}>planned from hours</div>}
                  {STEP_DAYS[item.frequency] && <span style={{ fontSize: 11, fontWeight: 600, color: "var(--muted)" }}>/pay</span>}
                </div>
                <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                  <button style={iconBtn} onClick={() => openEdit(item)} aria-label={`Edit ${item.label}`} title="Edit">
                    <Icon name="pencil" size={13} />
                  </button>
                  <button style={iconBtn} onClick={() => handleTogglePause(item)} aria-label={item.is_active ? `Pause ${item.label}` : `Resume ${item.label}`} title={item.is_active ? "Pause" : "Resume"}>
                    <Icon name={item.is_active ? "pause" : "play"} size={13} />
                  </button>
                  <button style={{ ...iconBtn, color: "#e11d48" }} onClick={() => handleDelete(item)} aria-label={`Delete ${item.label}`} title="Delete">
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}
