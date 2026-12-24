import { useEffect, useState }     from "react";
import ChecklistConfirmModal       from "../components/ChecklistConfirmModal";
import RecurringTab                from "../components/RecurringTab";
import PayHours                    from "../components/PayHours";
import NextMonthPlan, { CardsLikely } from "../components/NextMonthPlan";
import CashFlow                    from "../components/CashFlow";
import SpendingLimits              from "../components/SpendingLimits";
import SavingsGoals                from "../components/SavingsGoals";
import SavingsOverview             from "../components/SavingsOverview";
import DebtTrend                   from "../components/DebtTrend";
import ExtraPaid                   from "../components/ExtraPaid";
import { financialPlannerAPI }     from "../utils/api";
import Icon, { IconLabel, stripEmoji } from "../components/Icon";
import UnitSelect from "../components/UnitSelect";
import { moneyUnit } from "../utils/money";

const C = {
  blue:    "var(--accent)",
  green:   "#059669",
  red:     "#e11d48",
  amber:   "#f59e0b",
  purple:  "#7c3aed",
  text:    "var(--text)",
  muted:   "var(--muted)",
  border:  "var(--border)",
  card:    "var(--card)",
  bg:      "var(--bg)",
};

const DEBT_TYPE_LABELS = {
  credit_card:    "Credit Card",
  loan:           "Loan",
  line_of_credit: "Line of Credit",
  other:          "Other",
};

const CATEGORY_LABELS = {
  savings:       "Savings",
  debt_min:      "Debt Minimum",
  debt_extra:    "Extra Payment",
  fixed_expense: "Fixed Expense",
  temp_payment:  "Temp Payment",
  auto_debit:    "Auto Debit",
  transfer:      "Transfer",
  income:        "Income",
};

const CATEGORY_ICONS = {
  savings:       "piggy-bank",
  debt_min:      "credit-card",
  debt_extra:    "target",
  fixed_expense: "house",
  temp_payment:  "timer",
  auto_debit:    "warning",
  transfer:      "exchange",
  income:        "banknote",
};

const inputStyle = {
  width:        "100%",
  background:   "var(--card)",
  border:       "1px solid var(--border)",
  borderRadius: "8px",
  padding:      "10px 12px",
  color:        "var(--text)",
  fontSize:     "13px",
  fontFamily:   "inherit",
  fontWeight:   500,
  outline:      "none",
  boxSizing:    "border-box",
};

const labelStyle = {
  display:       "block",
  fontSize:      "11px",
  color:         "var(--muted2)",
  fontWeight:    600,
  textTransform: "uppercase",
  letterSpacing: "0.6px",
  marginBottom:  "5px",
};

export default function FinancialPlanner({
  refreshKey,
  debts, recurring, emergencyFund, currentPlan, checklist, loaded,
  rolledOver,
  addDebt, updateDebt, deleteDebt, setDebtOrder,
  addRecurring, updateRecurring, deleteRecurring,
  updateEmergencyFund,
  addChecklistItem, toggleChecklistItem, deleteChecklistItem,
  rolloverToNextMonth, generateChecklist,
  formatAmount, onAddExpense,
  currency = "CAD", getRate = c => (c === "CAD" ? 1 : null), onPlannerChanged = () => {},
}) {
  // Amounts in these forms are typed in this currency and saved in CAD.
  const [unit, setUnit] = useState(currency);
  useEffect(() => { setUnit(currency); }, [currency]);      // follow the app's currency
  const money = moneyUnit(unit, getRate);
  const [activeTab,    setActiveTab]    = useState("debts");
  const [moving,       setMoving]       = useState(false);      // changing the payoff order
  // Urgent debts: paid first, in the order they were marked; the rest by interest.
  const urgentDebts = debts.filter(d => d.is_active && d.priority !== null && d.priority !== undefined)
                           .sort((a, b) => a.priority - b.priority);
  async function toggleUrgent(debt) {
    const ids = urgentDebts.map(d => d.id);
    const next = ids.includes(debt.id) ? ids.filter(id => id !== debt.id) : [...ids, debt.id];
    setMoving(true);
    try { await setDebtOrder(next.length ? next : null); }
    catch (e) { showMsg(e.message || "Couldn't change it. Deploy the latest server and try again."); }
    finally { setMoving(false); }
  }
  const [planMonth,    setPlanMonth]    = useState("this");
  const [payFilter,    setPayFilter]    = useState("all");       // all | bills | debts
  // Card balances from statements, for the trend on each card and in total.
  const [cardHistory,  setCardHistory]  = useState({ cards: {}, total: [] });
  useEffect(() => {
    let live = true;
    financialPlannerAPI.getDebtHistory().then(h => { if (live) setCardHistory(h); }).catch(() => {});
    return () => { live = false; };
  }, [debts]);
  const whole = v => fmt(Math.round(parseFloat(v) || 0)).replace(/\.00$/, "");
  // How the Planner pays the cards (usage targets or highest rate first), for the wording below.
  const [cardStrategy, setCardStrategy] = useState(null);
  const [planInfo, setPlanInfo] = useState(null);          // the plan being followed: target this month, leftover debt
  const takePlan = d => { setCardStrategy(d.strategy || "avalanche"); setPlanInfo(d); };
  useEffect(() => { financialPlannerAPI.getUsagePlan().then(takePlan).catch(() => {}); }, [debts]);
  const [planBusy, setPlanBusy] = useState(false);
  async function switchPlan(strategy, leftoverId, base) {
    setPlanBusy(true);
    try {
      takePlan(await financialPlannerAPI.saveCardPlan({ strategy, ...(leftoverId ? { leftover_debt: leftoverId } : {}), ...(base !== undefined ? { double_base: base } : {}) }));
      onPlannerChanged();
    } catch (e) { showMsg(e.message || "Couldn't change the plan."); }
    finally { setPlanBusy(false); }
  }
  // What the cards owe now (the same balances as the cards below and Aurora); the chart is by statement.
  const cardsNow = debts.filter(d => d.is_active && d.debt_type === "credit_card")
                        .reduce((t, d) => t + (parseFloat(d.current_balance) || 0), 0);
  const [showDebtForm, setShowDebtForm] = useState(false);
  const [editingDebt,  setEditingDebt]  = useState(null);
  const [showItemForm, setShowItemForm] = useState(false);
  const [saving,       setSaving]       = useState(false);
  const [toast,        setToast]        = useState("");
  const [confirmItem,  setConfirmItem]  = useState(null);

  const [debtForm, setDebtForm] = useState({
    name:"", debt_type:"credit_card",
    current_balance:"", annual_interest_rate:"",
    minimum_payment:"", credit_limit:"",
    due_day:"", avalanche_order:"", notes:"",
  });

  const [itemForm, setItemForm] = useState({
    label:"", amount:"", category:"debt_min",
    due_day:"", is_auto_debit:false, sort_order:0,
  });

  const [fundBalance, setFundBalance] = useState("");
  const [editingFund, setEditingFund] = useState(false);

  const fmt = (v, item) => formatAmount
    ? formatAmount(parseFloat(v) || 0, item)
    : `$${(parseFloat(v) || 0).toFixed(2)}`;

  function showMsg(msg) {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }

  // ── Debt handlers ──
  function openAddDebt() {
    setDebtForm({
      name:"", debt_type:"credit_card",
      current_balance:"", annual_interest_rate:"",
      minimum_payment:"", credit_limit:"",
      due_day:"", avalanche_order: debts.length + 1, notes:"",
    });
    setEditingDebt(null);
    setShowDebtForm(true);
  }

  function openEditDebt(debt) {
    setDebtForm({
      name:                debt.name,
      debt_type:           debt.debt_type,
      current_balance:     money.fromItem(debt, "current_balance"),
      annual_interest_rate:debt.annual_interest_rate,
      minimum_payment:     money.fromItem(debt, "minimum_payment"),
      credit_limit:        debt.credit_limit ? money.fromItem(debt, "credit_limit") : "",
      due_day:             debt.due_day || "",
      avalanche_order:     debt.avalanche_order,
      notes:               debt.notes || "",
    });
    setEditingDebt(debt);
    setShowDebtForm(true);
  }

  async function handleSaveDebt() {
    if (!debtForm.name || !debtForm.current_balance) {
      showMsg("Please fill in name and balance"); return;
    }
    setSaving(true);
    try {
      const payload = {
        ...debtForm,
        current_balance:      money.toCAD(debtForm.current_balance)     || 0,
        annual_interest_rate: parseFloat(debtForm.annual_interest_rate) || 0,
        minimum_payment:      money.toCAD(debtForm.minimum_payment)     || 0,
        credit_limit:         debtForm.credit_limit ? money.toCAD(debtForm.credit_limit) : null,
        ...money.debtOriginals(debtForm),
        due_day:              debtForm.due_day ? parseInt(debtForm.due_day) : null,
        avalanche_order:      parseInt(debtForm.avalanche_order) || 1,
      };
      if (editingDebt) {
        await updateDebt(editingDebt.id, payload);
        showMsg("Debt updated!");
      } else {
        await addDebt(payload);
        showMsg("Debt added!");
      }
      setShowDebtForm(false);
    } catch (err) {
      showMsg(err.message || "Failed to save debt");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteDebt(id) {
    if (!window.confirm("Delete this debt?")) return;
    try {
      await deleteDebt(id);
      showMsg("Debt deleted");
    } catch (err) {
      showMsg(err.message || "Failed to delete");
    }
  }

  async function handleGenerateChecklist() {
    if (!window.confirm(
      "Refresh this month's payments?\n\n" +
      "This will:\n" +
      "• Add any missing recurring and card/loan payments\n" +
      "• Update unpaid ones to match Payments → Set up and your Debts\n" +
      "• Set the card payments by your plan (Analytics: Debt-free or Card usage)\n\n" +
      "Paid ones and one-offs you added are kept."
    )) return;
    try {
      const result = await generateChecklist();
      showMsg(result.message);
      setActiveTab("payments");
      setPlanMonth("this");
    } catch (err) {
      showMsg(err.message || "Failed to generate checklist");
    }
  }

  // ── Checklist handlers ──
  async function handleToggle(id) {
    const item = checklist.find(i => i.id === id);
    if (!item) return;

    // Unticking — no confirmation needed
    if (item.is_completed) {
      try {
        await toggleChecklistItem(id);
        showMsg("Unmarked");
      } catch (err) {
        showMsg(err.message || "Failed to update");
      }
      return;
    }

    // Every payment asks how much was paid: the planned amount (ready to confirm) or another.
    setConfirmItem(item);
  }

  // Paid: no expense is added here; the statement upload brings it in.
  async function handleConfirm({ paid, adjust = true }) {
    const item = confirmItem;
    setConfirmItem(null);

    try {
      // A different amount is typed in the app's currency; the server works in CAD.
      const paidCad = paid ? money.toCAD(paid) : null;
      const result = await toggleChecklistItem(item.id, paidCad, adjust);

      if (result?.debt_updated) {
        showMsg(`Balance updated! New: ${fmt(result.debt_updated.current_balance, { original_currency: result.debt_updated.original_currency, original_amount: result.debt_updated.original_current_balance })}`);
      } else if (result?.fund_updated) {
        showMsg(`Emergency fund: ${fmt(result.fund_updated.current_balance)}`);
      } else {
        showMsg("Marked paid");
      }
    } catch (err) {
      showMsg(err.message || "Failed to update");
    }
  }

  async function handleAddItem() {
    if (!itemForm.label) { showMsg("Please enter a label"); return; }
    setSaving(true);
    try {
      await addChecklistItem({
        ...itemForm,
        amount:  itemForm.amount  ? money.toCAD(itemForm.amount)  : null,
        ...(itemForm.amount ? money.original(itemForm.amount) : {}),
        due_day: itemForm.due_day ? parseInt(itemForm.due_day)   : null,
      });
      setItemForm({ label:"", amount:"", category:"debt_min", due_day:"", is_auto_debit:false, sort_order:0 });
      setShowItemForm(false);
      showMsg("Item added!");
    } catch (err) {
      showMsg(err.message || "Failed to add item");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteItem(id) {
    try {
      await deleteChecklistItem(id);
      showMsg("Item removed");
    } catch (err) {
      showMsg(err.message || "Failed to delete");
    }
  }

  async function handleUpdateFund() {
    try {
      await updateEmergencyFund({ current_balance: money.toCAD(fundBalance) || 0 });
      setEditingFund(false);
      showMsg("Emergency fund updated!");
    } catch (err) {
      showMsg(err.message || "Failed to update");
    }
  }

  async function handleRollover() {
    const now      = new Date();
    const lastDay  = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = lastDay - now.getDate();

    if (!window.confirm(
      `Force Rollover Warning\n\n` +
      `You still have ${daysLeft} days left in this month.\n\n` +
      `This will:\n` +
      `• Apply this month's interest to ALL debts early\n` +
      `• Create next month's plan\n` +
      `• Reset all checklist items to unchecked\n\n` +
      `Do NOT click OK unless you're sure!\n` +
      `Auto rollover happens on the 1st automatically.`
    )) return;

    try {
      const result = await rolloverToNextMonth();
      showMsg(result.message);
    } catch (err) {
      showMsg(err.message || "Failed to rollover");
    }
  }

  // ── Computed values ──
  const totalDebt      = debts.filter(d => d.is_active).reduce((s, d) => s + (parseFloat(d.current_balance) || 0), 0);
  const totalMinimums  = debts.filter(d => d.is_active).reduce((s, d) => s + (parseFloat(d.minimum_payment) || 0), 0);
  const completedItems = checklist.filter(i => i.is_completed).length;

  if (!loaded) {
    return (
      <div style={{ textAlign:"center", padding:"60px 20px", color:C.muted }}>
        Loading Financial Planner...
      </div>
    );
  }

  return (
    <>
      {/* ── Toast ── */}
      {toast && (
        <div style={{
          position:"fixed", top:20, left:"50%", transform:"translateX(-50%)",
          background:"var(--text)", color:"var(--card)", padding:"10px 20px",
          borderRadius:8, fontSize:13, fontWeight:600, zIndex:999, fontFamily:"inherit",
          display:"flex", alignItems:"center", gap:8,
        }}>
          <Icon name="check-circle" size={15} />
          {toast}
        </div>
      )}

      {/* ── Page header ── */}
      <div style={{ marginBottom:24 }}>
        <div className="page-title">Financial Planner</div>
        <div className="page-sub">{cardStrategy === "usage" ? "Card usage plan" : cardStrategy === "double" ? "Double card minimums" : "Avalanche debt payoff"} · Monthly checklist · Emergency fund</div>
        {cardStrategy && (
          <div role="status" style={{ marginTop:12, padding:"10px 12px", borderRadius:12, border:"1px solid var(--accent)",
                                      background:"var(--accent-bg)", display:"flex", gap:10, alignItems:"center", flexWrap:"wrap" }}>
            <div style={{ flex:"1 1 240px", minWidth:0 }}>
              <div style={{ fontSize:11, fontWeight:700, letterSpacing:0.5, textTransform:"uppercase", color:"var(--accent-text)" }}>Plan you're following</div>
              <div style={{ fontSize:14, fontWeight:700, color:"var(--text)", marginTop:2 }}>
                {cardStrategy === "double" ? "Double card minimums" : cardStrategy === "usage" ? "Card usage plan" : "Avalanche (highest interest first)"}
              </div>
              <div style={{ fontSize:12, color:"var(--muted)", marginTop:2, lineHeight:1.4 }}>
                {cardStrategy === "double"
                  ? `Every card pays twice its bank minimum${parseFloat(planInfo?.double_base) > 0 ? `, and at least ${whole(planInfo.double_base)}` : ""}. What your card plan${planInfo?.this_month_target != null ? ` (${planInfo.this_month_target}% this month)` : ""} would have paid the cards beyond that goes to ${planInfo?.leftover_debt?.name || "the debt you pick"}. Other debts and EMIs keep their own payments.`
                  : cardStrategy === "usage"
                  ? `Each card pays enough to keep all cards under ${planInfo?.this_month_target != null ? `${planInfo.this_month_target}%` : "this month's target"} of their limits; the rest goes to the highest interest.`
                  : "Every debt gets its minimum; cards over 90% come just under it; everything left over goes to the highest-interest debt."}
                {" "}This month's payments below follow it.
              </div>
              {(planInfo?.with_usual_spending?.warnings || []).map(m => <CardsLikely key={m.month} m={m} fmt={fmt} />)}
            </div>
            <select value={cardStrategy} disabled={planBusy} aria-label="Plan the Planner follows"
              onChange={e => switchPlan(e.target.value)}
              style={{ padding:"7px 9px", borderRadius:8, border:"1px solid var(--border)", background:"var(--card)", color:"var(--text)", fontSize:13 }}>
              <option value="avalanche">Avalanche</option>
              <option value="usage">Card usage plan</option>
              <option value="double">Double card minimums</option>
            </select>
            {cardStrategy === "double" && (planInfo?.leftover_choices || []).length > 0 && (
              <select value={planInfo?.leftover_debt?.id || ""} disabled={planBusy} aria-label="Debt that gets what's left over"
                onChange={e => switchPlan("double", Number(e.target.value))}
                style={{ padding:"7px 9px", borderRadius:8, border:"1px solid var(--border)", background:"var(--card)", color:"var(--text)", fontSize:13 }}>
                {!planInfo?.leftover_debt && <option value="">Leftover to…</option>}
                {planInfo.leftover_choices.map(d => <option key={d.id} value={d.id}>Leftover → {d.name}</option>)}
              </select>
            )}
            {cardStrategy === "double" && planInfo?.double_base !== undefined && (
              <label style={{ display:"inline-flex", alignItems:"center", gap:6, fontSize:13, color:"var(--text)" }}>
                At least
                <input key={planInfo.double_base} type="number" inputMode="decimal" min={0} max={5000} disabled={planBusy}
                  defaultValue={parseFloat(planInfo.double_base)}
                  onBlur={e => { const v = e.target.value.trim(); if (v !== "" && parseFloat(v) !== parseFloat(planInfo.double_base)) switchPlan("double", undefined, v); }}
                  onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
                  style={{ width:80, padding:"7px 9px", borderRadius:8, border:"1px solid var(--border)", background:"var(--card)", color:"var(--text)", fontSize:13, fontFamily:"inherit" }} />
                CAD per card
              </label>
            )}
          </div>
        )}
      </div>

      {/* ── Auto rollover notification ── */}
      {rolledOver && (
        <div style={{
          background:"var(--pos-bg)", border:"1px solid var(--pos-border)", borderRadius:12,
          padding:"14px 18px", marginBottom:20, display:"flex", alignItems:"center", gap:12,
        }}>
          <Icon name="party" size={24} color="#059669" />
          <div>
            <div style={{ fontWeight:700, color:"#059669", fontSize:14, marginBottom:3 }}>
              New month started — checklist built from your recurring payments!
            </div>
            <div style={{ fontSize:12, color:"var(--muted)" }}>
              Interest applied to all debts. Checklist reset for{" "}
              {currentPlan
                ? new Date(currentPlan.year, currentPlan.month - 1)
                    .toLocaleDateString("en-US", { month:"long", year:"numeric" })
                : "this month"
              }
            </div>
          </div>
        </div>
      )}

      {/* ── Summary cards ── */}
      <div className="stat-grid" style={{ marginBottom:24 }}>
        {[
          { label:"Total Debt",       value:fmt(totalDebt),      sub:`${debts.filter(d=>d.is_active).length} active debts` },
          { label:"Monthly Minimums", value:fmt(totalMinimums),  sub:"total minimum payments" },
          { label:"Emergency Fund",   value:fmt(emergencyFund ? emergencyFund.current_balance : 0),
            sub:emergencyFund?`${emergencyFund.progress_percent}% of ${fmt(emergencyFund.target_amount)}`:"Not set up",
            tone:emergencyFund?.is_funded?"#10b981":undefined },
          { label:"Payments",         value:`${completedItems}/${checklist.length}`, sub:"paid this month",
            tone:completedItems===checklist.length&&checklist.length>0?"#10b981":undefined },
        ].map(card => (
          <div key={card.label} className="card" style={{ margin:0, padding:"16px 18px", minWidth:0 }}>
            <div style={{ fontSize:12, fontWeight:600, color:"var(--muted)", marginBottom:6 }}>{card.label}</div>
            <div style={{ fontSize:"clamp(17px, 4.6vw, 24px)", fontWeight:700, letterSpacing:"-0.6px", lineHeight:1.15, marginBottom:4, color:card.tone || "var(--text)" }}>{card.value}</div>
            <div style={{ fontSize:12, color:"var(--muted)" }}>{card.sub}</div>
          </div>
        ))}
      </div>

      {/* ── Tabs ── */}
      <div style={{
        display:"flex", gap:4, marginBottom:20,
        background:C.card, border:`1px solid ${C.border}`,
        borderRadius:10, padding:4,
        overflowX:"auto", WebkitOverflowScrolling:"touch", scrollbarWidth:"none",
      }}>
        {[
          { id:"debts",     label:"Debts",     icon:"credit-card" },
          { id:"payments",  label:"Payments",  icon:"list-checks" },
          { id:"cashflow",  label:"Cash flow", icon:"calendar"    },
          { id:"limits",    label:"Limits",    icon:"target"      },
          { id:"fund",      label:"Savings",   icon:"shield"      },
        ].map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
            background:   activeTab===tab.id ? C.blue : "transparent",
            color:        activeTab===tab.id ? "var(--accent-ink)" : C.muted,
            border:       "none", padding:"8px 18px", borderRadius:7,
            fontWeight:   600, fontSize:13, fontFamily:"inherit",
            cursor:       "pointer", transition:"all 0.15s", whiteSpace:"nowrap",
            display:"inline-flex", alignItems:"center", gap:6,
          }}>
            <Icon name={tab.icon} size={14} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* ════════════════════════════════════
          TAB 1 — DEBTS
      ════════════════════════════════════ */}
      {activeTab === "debts" && (
        <>
          {cardHistory.total.length >= 2 && (
            <div className="card" style={{ marginBottom:16 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", gap:8 }}>
                <span style={{ fontSize:13, fontWeight:600, color:"var(--muted)" }}>All cards</span>
                <span style={{ fontSize:20, fontWeight:700 }}>{whole(cardsNow)}</span>
              </div>
              <div style={{ fontSize:12, color:"var(--muted)", textAlign:"right" }}>
                owed now · the line is each month's statements
                {Math.abs(cardsNow - parseFloat(cardHistory.total[cardHistory.total.length - 1].balance)) >= 1 &&
                  <> (last: {whole(cardHistory.total[cardHistory.total.length - 1].balance)})</>}
              </div>
              <DebtTrend points={cardHistory.total} fmt={whole} height={70} endLabel="as of" />
            </div>
          )}
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16, flexWrap:"wrap", gap:8 }}>
            <div style={{ fontSize:13, color:C.muted, display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
              {urgentDebts.length
                ? <>Urgent first ({urgentDebts.map(d => d.name).join(", ")}), then highest interest
                    {setDebtOrder && <button className="btn-ghost" style={{ padding:"4px 8px", fontSize:12, color:"var(--accent-text)" }}
                      onClick={() => setDebtOrder(null).catch(e => showMsg(e.message))}>Clear urgent</button>}</>
                : cardStrategy === "usage"
                  ? "Cards: paid down to this month's usage target (see Limits). Other debts: highest interest first. Tap \"Pay first\" on up to 3 urgent debts."
                  : cardStrategy === "double"
                  ? "Cards: twice their bank minimum, or the least per card you set above. The rest of the card plan's budget goes to the debt picked above; EMIs keep their own payments."
                  : "Highest interest first (saves the most). Tap \"Pay first\" on up to 3 urgent debts."}
            </div>
            <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
              {(debts.length > 0 || recurring.length > 0) && (
                <button
                  onClick={handleGenerateChecklist}
                  style={{ background:"var(--pos-bg)", color:C.green, border:"1px solid var(--pos-border)", padding:"9px 16px", borderRadius:8, fontWeight:600, fontSize:13, cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap", display:"inline-flex", alignItems:"center", gap:6 }}
                >
                  <Icon name="refresh" size={14} /> Refresh payments
                </button>
              )}
              <button className="btn-primary" onClick={openAddDebt} style={{ padding:"9px 20px", fontSize:13 }}>
                + Add Debt
              </button>
            </div>
          </div>

          {/* Add/Edit form */}
          {showDebtForm && (
            <div className="card" style={{ marginBottom:20, border:`1.5px solid ${C.blue}` }}>
              <div className="card-title" style={{ marginBottom:16 }}>
                {editingDebt ? "Edit Debt" : "Add New Debt"}
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label style={labelStyle}>Debt Name *</label>
                  <input style={inputStyle} placeholder="e.g. CIBC Visa" value={debtForm.name} onChange={e => setDebtForm(p => ({ ...p, name:e.target.value }))} />
                </div>
                <div className="form-group">
                  <label style={labelStyle}>Type</label>
                  <select style={inputStyle} value={debtForm.debt_type} onChange={e => setDebtForm(p => ({ ...p, debt_type:e.target.value }))}>
                    <option value="credit_card">Credit Card</option>
                    <option value="loan">Loan</option>
                    <option value="line_of_credit">Line of Credit</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="form-group">
                  <label style={labelStyle}>Current Balance *</label>
                  <input style={inputStyle} type="number" inputMode="decimal" placeholder="0.00" value={debtForm.current_balance} onChange={e => setDebtForm(p => ({ ...p, current_balance:e.target.value }))} />
                  <UnitSelect unit={money.unit} onChange={setUnit} getRate={getRate} style={{ marginTop: 6 }} />
                </div>
                <div className="form-group">
                  <label style={labelStyle}>Annual Interest Rate (%)</label>
                  <input style={inputStyle} type="number" inputMode="decimal" placeholder="e.g. 21.99" value={debtForm.annual_interest_rate} onChange={e => setDebtForm(p => ({ ...p, annual_interest_rate:e.target.value }))} />
                </div>
                <div className="form-group">
                  <label style={labelStyle}>Minimum Payment ($)</label>
                  <input style={inputStyle} type="number" inputMode="decimal" placeholder="0.00" value={debtForm.minimum_payment} onChange={e => setDebtForm(p => ({ ...p, minimum_payment:e.target.value }))} />
                </div>
                <div className="form-group">
                  <label style={labelStyle}>Credit Limit ($)</label>
                  <input style={inputStyle} type="number" inputMode="decimal" placeholder="Optional" value={debtForm.credit_limit} onChange={e => setDebtForm(p => ({ ...p, credit_limit:e.target.value }))} />
                </div>
                <div className="form-group">
                  <label style={labelStyle}>Due Day (of month)</label>
                  <input style={inputStyle} type="number" placeholder="e.g. 15" value={debtForm.due_day} onChange={e => setDebtForm(p => ({ ...p, due_day:e.target.value }))} />
                </div>
                <div className="form-group">
                  <label style={labelStyle}>Payoff order</label>
                  <input style={{ ...inputStyle, background:"var(--bg)", color:C.muted }} type="number" placeholder="Set with ▲ ▼ on the list" value={debtForm.avalanche_order} readOnly />
                </div>
              </div>
              <div className="form-group">
                <label style={labelStyle}>Notes</label>
                <input style={inputStyle} placeholder="Optional notes..." value={debtForm.notes} onChange={e => setDebtForm(p => ({ ...p, notes:e.target.value }))} />
              </div>
              <div style={{ display:"flex", gap:8 }}>
                <button className="btn-primary" onClick={handleSaveDebt} disabled={saving} style={{ flex:1, opacity:saving?0.7:1 }}>
                  {saving ? "Saving..." : editingDebt ? "Update Debt" : "Add Debt"}
                </button>
                <button className="btn-secondary" onClick={() => setShowDebtForm(false)}>Cancel</button>
              </div>
            </div>
          )}

          {/* Debt cards */}
          {debts.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon"><Icon name="credit-card" size={40} strokeWidth={1.5} /></div>
              <div style={{ fontWeight:600, color:"var(--faint)", fontSize:15, marginBottom:6 }}>No debts added yet</div>
              <div style={{ fontSize:13, color:"var(--faint)" }}>Click "+ Add Debt" to start tracking</div>
            </div>
          ) : debts.map((debt, i) => {
            const utilPct = debt.utilization_percent;
            const colors  = [C.red, C.amber, C.blue, "#7c3aed", C.green, "#0891b2"];
            const color   = colors[i % colors.length];
            return (
              <div key={debt.id} className="card" style={{ marginBottom:14, border:debt.is_active?`1px solid ${C.border}`:"1px dashed var(--border)", opacity:debt.is_active?1:0.6 }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                    <div style={{ width:32, height:32, borderRadius:"50%", background:color, color:"var(--card)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, fontWeight:800, flexShrink:0 }}>
                      {debt.avalanche_order}
                    </div>
                    <div>
                      <div style={{ fontWeight:800, fontSize:15, color:C.text, letterSpacing:"-0.3px" }}>{debt.name}</div>
                      <div style={{ fontSize:11, color:C.muted, marginTop:1 }}>
                        {DEBT_TYPE_LABELS[debt.debt_type]} · {debt.annual_interest_rate}% APR
                        {debt.due_day && ` · Due day ${debt.due_day}`}
                        {(() => {
                          const payers = recurring.filter(r => r.is_active && r.debt === debt.id && r.category !== "income");
                          return payers.length ? ` · paid by "${payers.map(r => r.label).join('", "')}" in Recurring` : "";
                        })()}
                      </div>
                      {/* Urgent: paid first, before everything sorted by interest. */}
                      {debt.is_active && setDebtOrder && (() => {
                        const urgent = debt.priority !== null && debt.priority !== undefined;
                        return (
                          <button disabled={moving || (!urgent && urgentDebts.length >= 3)} onClick={() => toggleUrgent(debt)} aria-pressed={urgent}
                            title={!urgent && urgentDebts.length >= 3 ? "Up to 3 urgent debts. Un-mark one first." : undefined}
                            style={{ marginTop:8, minHeight:34, padding:"6px 12px", borderRadius:100, fontSize:12, fontWeight:700,
                                     cursor:"pointer", fontFamily:"inherit", display:"inline-flex", alignItems:"center", gap:5,
                                     opacity: !urgent && urgentDebts.length >= 3 ? 0.4 : 1,
                                     border:`1px solid ${urgent ? "var(--accent)" : "var(--border)"}`,
                                     background: urgent ? "var(--accent-bg)" : "transparent",
                                     color: urgent ? "var(--accent-text)" : "var(--muted)" }}>
                            <Icon name={urgent ? "check-circle" : "plus"} size={13} />
                            {urgent ? `Urgent · paid first${urgentDebts.length > 1 ? ` (#${debt.priority})` : ""}` : "Pay first"}
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                  <div style={{ display:"flex", gap:6 }}>
                    <button onClick={() => openEditDebt(debt)} className="btn-secondary" style={{ padding:"6px 12px", fontSize:11, display:"inline-flex", alignItems:"center", gap:4 }}><Icon name="pencil" size={12} /> Edit</button>
                    <button onClick={() => handleDeleteDebt(debt.id)} className="btn-danger" style={{ padding:"6px 10px", fontSize:11, display:"inline-flex", alignItems:"center", }} aria-label="Delete debt"><Icon name="trash" size={13} /></button>
                  </div>
                </div>

                <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(120px,1fr))", gap:10, marginBottom:utilPct!==null?14:0 }}>
                  {[
                    { label:"Balance",    value:fmt(debt.current_balance, { original_currency: debt.original_currency, original_amount: debt.original_current_balance }), color:C.red },
                    { label:"Min Pay",    value:fmt(debt.minimum_payment, { original_currency: debt.original_currency, original_amount: debt.original_minimum_payment }), color:C.text },
                    { label:"Monthly %", value:fmt(debt.monthly_interest_amount), color:C.amber },
                    debt.credit_limit ? { label:"Limit", value:fmt(debt.credit_limit, { original_currency: debt.original_currency, original_amount: debt.original_credit_limit }), color:C.muted } : null,
                  ].filter(Boolean).map(stat => (
                    <div key={stat.label} style={{ background:"var(--subtle)", borderRadius:8, padding:"10px 12px", border:"1px solid var(--subtle2)" }}>
                      <div style={{ fontSize:10, color:C.muted, fontWeight:600, textTransform:"uppercase", letterSpacing:"0.5px", marginBottom:3 }}>{stat.label}</div>
                      <div style={{ fontWeight:700, fontSize:14, color:stat.color, letterSpacing:"-0.3px" }}>{stat.value}</div>
                    </div>
                  ))}
                </div>

                {utilPct !== null && (
                  <div>
                    <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, marginBottom:5, fontWeight:500 }}>
                      <span style={{ color:C.muted }}>Credit Utilization</span>
                      <span style={{ fontWeight:700, color:utilPct>80?C.red:utilPct>50?C.amber:C.green }}>{utilPct}%</span>
                    </div>
                    <div style={{ background:"var(--subtle2)", borderRadius:100, height:6, overflow:"hidden" }}>
                      <div style={{ height:"100%", borderRadius:100, background:utilPct>80?C.red:utilPct>50?C.amber:C.green, width:`${utilPct}%`, transition:"width 0.6s" }} />
                    </div>
                  </div>
                )}

                {debt.statement_balance !== null && debt.statement_balance !== undefined && (() => {
                  const stmt = parseFloat(debt.statement_balance), mine = parseFloat(debt.current_balance);
                  const paidDown = stmt - mine;                       // more than 0: paid off since the statement
                  const when = new Date(`${debt.statement_date}T12:00:00`).toLocaleDateString("en-US", { month:"short", day:"numeric" });
                  const good = paidDown >= 1;
                  return (
                    <div style={{ marginTop:12, padding:"10px 12px", borderRadius:8, background: good ? "var(--pos-bg)" : "var(--subtle)",
                                  border:`1px solid ${good ? "var(--pos-border)" : "var(--subtle2)"}`, display:"flex", alignItems:"center",
                                  justifyContent:"space-between", gap:10, flexWrap:"wrap" }}>
                      <div style={{ fontSize:12, color:"var(--muted)", lineHeight:1.5 }}>
                        {good && (
                          <span style={{ display:"block", fontSize:13, fontWeight:700, color:"var(--pos-text)" }}>
                            Good job! {fmt(paidDown)} paid off since the {when} statement
                          </span>
                        )}
                        Last statement ({when}): <strong style={{ color:"var(--text)" }}>{fmt(stmt)}</strong>
                        {!good && Math.abs(paidDown) >= 1 && <span style={{ display:"block" }}>Your Planner is {fmt(-paidDown)} higher</span>}
                        {Math.abs(paidDown) < 1 && <span style={{ display:"block" }}>Same as your Planner</span>}
                      </div>
                      {Math.abs(paidDown) >= 1 && (
                        <button className="btn-secondary" style={{ padding:"6px 12px", fontSize:12 }}
                          onClick={() => window.confirm(`Set ${debt.name} to ${fmt(stmt)}, the balance on the ${when} statement?`)
                            && updateDebt(debt.id, { current_balance: stmt }).then(() => showMsg(`${debt.name} set to the statement balance`)).catch(e => showMsg(e.message || "Couldn't update"))}>
                          Use statement balance
                        </button>
                      )}
                    </div>
                  );
                })()}

                <DebtTrend points={cardHistory.cards[debt.id]} fmt={whole} />

                {debt.notes && <div style={{ fontSize:11, color:C.muted, marginTop:10, fontStyle:"italic" }}>{debt.notes}</div>}
              </div>
            );
          })}
        </>
      )}

      {/* ════════════════════════════════════
          TAB 2 — MONTHLY CHECKLIST
      ════════════════════════════════════ */}
      {activeTab === "cashflow" && (
        <CashFlow refreshKey={refreshKey} fmt={v => fmt(Math.round(parseFloat(v) || 0)).replace(/\.00$/, "")} recurring={recurring} debts={debts} checklist={checklist}
          currency={currency} getRate={getRate} onPlannerChanged={onPlannerChanged} />
      )}

      {activeTab === "payments" && (
        <div style={{ display:"inline-flex", gap:4, marginBottom:14, background:"var(--bg)", border:"1px solid var(--border)", borderRadius:8, padding:3 }}>
          {[["this", "This month"], ["next", "Next month"], ["hours", "Income"], ["setup", "Set up"]].map(([id, label]) => (
            <button key={id} onClick={() => setPlanMonth(id)} style={{
              background: planMonth === id ? C.blue : "transparent", color: planMonth === id ? "var(--accent-ink)" : C.muted,
              border:"none", borderRadius:6, padding:"6px 12px", fontWeight:600, fontSize:12, cursor:"pointer", fontFamily:"inherit",
            }}>{label}</button>
          ))}
        </div>
      )}

      {activeTab === "payments" && planMonth === "next" && (
        <NextMonthPlan fmt={fmt} recurring={recurring} debts={debts} labels={CATEGORY_LABELS} icons={CATEGORY_ICONS} />
      )}

      {activeTab === "payments" && planMonth === "this" && (
        <>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16, flexWrap:"wrap", gap:10 }}>
            <div>
              <div style={{ fontSize:14, fontWeight:700, color:"var(--text)", letterSpacing:"-0.2px" }}>
                {currentPlan
                  ? new Date(currentPlan.year, currentPlan.month - 1)
                      .toLocaleDateString("en-US", { month:"long", year:"numeric" })
                  : "Loading..."
                }
              </div>
              <div style={{ fontSize:12, color:"var(--muted)", marginTop:2, display:"flex", alignItems:"center", gap:5 }}>
                {completedItems}/{checklist.length} paid
                {checklist.length > 0 && completedItems === checklist.length && <Icon name="party" size={13} color="#059669" />}
              </div>
            </div>
            <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
              <button onClick={handleRollover} style={{ background:"var(--bg)", color:"var(--muted)", border:"1px solid var(--border)", padding:"7px 12px", borderRadius:8, fontWeight:600, fontSize:11, cursor:"pointer", fontFamily:"inherit", display:"inline-flex", alignItems:"center", gap:5 }}>
                <Icon name="refresh" size={12} /> Force Rollover
              </button>
              <button className="btn-primary" onClick={() => setShowItemForm(p => !p)} style={{ padding:"9px 18px", fontSize:13 }}>
                + One-off payment
              </button>
            </div>
          </div>

          {/* Expected income, payments and what's left, like Next month */}
          {checklist.length > 0 && (() => {
            const amt = i => parseFloat(i.is_completed && i.paid_amount ? i.paid_amount : i.amount) || 0;
            // Income isn't a checklist item: the plan's total comes from the income in Set up.
            const incomeTotal = parseFloat(currentPlan?.total_income) || 0;
            const pays = checklist.filter(i => i.category !== "income" && i.category !== "debt_extra");
            const extras = checklist.filter(i => i.category === "debt_extra" && (parseFloat(i.amount) || 0) > 0);
            const payTotal = pays.reduce((t, i) => t + amt(i), 0);
            const paid = pays.filter(i => i.is_completed).reduce((t, i) => t + amt(i), 0);
            const left = incomeTotal - payTotal;
            const extraTotal = extras.reduce((t, i) => t + amt(i), 0);
            const stat = (label, value, color, sub) => (
              <div style={{ flex:"1 1 130px" }}>
                <div style={{ fontSize:11, fontWeight:600, color:"var(--muted)", textTransform:"uppercase", letterSpacing:"0.4px" }}>{label}</div>
                <div style={{ fontSize:20, fontWeight:700, color, marginTop:3 }}>{value}</div>
                {sub && <div style={{ fontSize:11, color:"var(--muted)", marginTop:2 }}>{sub}</div>}
              </div>
            );
            return (
              <div className="card" style={{ marginBottom:12, display:"flex", flexWrap:"wrap", gap:20 }}>
                {stat("Expected income", incomeTotal > 0 ? fmt(incomeTotal) : "None added", "#059669",
                      incomeTotal > 0 ? "from your income in Set up" : "Add it in Set up")}
                {stat("Payments", fmt(payTotal), C.text, `${fmt(paid)} paid · ${fmt(payTotal - paid)} to pay`)}
                {incomeTotal > 0 && stat(left < 0 ? "Short by" : "Left over", fmt(Math.abs(left)), left < 0 ? "#dc2626" : "#059669",
                      left < 0 ? "payments are more than income"
                        : extraTotal > 0 ? `${fmt(extraTotal)} of it goes to ${extras.map(i => i.linked_debt_name || stripEmoji(i.label).split(" — ")[0]).join(", ")} as extra` : null)}
              </div>
            );
          })()}

          {/* Add item form */}
          {showItemForm && (
            <div className="card" style={{ marginBottom:16, border:`1.5px solid ${C.blue}` }}>
              <div className="card-title" style={{ marginBottom:4 }}>New one-off payment</div>
              <div style={{ fontSize:12, color:C.muted, marginBottom:14 }}>
                For this month only. For payments that repeat every month, use Set up.
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label style={labelStyle}>Label *</label>
                  <input style={inputStyle} placeholder="e.g. Pay CIBC minimum" value={itemForm.label} onChange={e => setItemForm(p => ({ ...p, label:e.target.value }))} />
                </div>
                <div className="form-group">
                  <label style={labelStyle}>Amount</label>
                  <input style={inputStyle} type="number" inputMode="decimal" placeholder="Optional" value={itemForm.amount} onChange={e => setItemForm(p => ({ ...p, amount:e.target.value }))} />
                  <UnitSelect unit={money.unit} onChange={setUnit} getRate={getRate} style={{ marginTop: 6 }} />
                </div>
                <div className="form-group">
                  <label style={labelStyle}>Category</label>
                  <select style={inputStyle} value={itemForm.category} onChange={e => setItemForm(p => ({ ...p, category:e.target.value }))}>
                    {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label style={labelStyle}>Due Day</label>
                  <input style={inputStyle} type="number" placeholder="e.g. 15" value={itemForm.due_day} onChange={e => setItemForm(p => ({ ...p, due_day:e.target.value }))} />
                </div>
              </div>

              <div
                onClick={() => setItemForm(p => ({ ...p, is_auto_debit:!p.is_auto_debit }))}
                style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 12px", background:itemForm.is_auto_debit?"var(--warn-bg)":"var(--subtle)", border:`1.5px solid ${itemForm.is_auto_debit?C.amber:C.border}`, borderRadius:8, cursor:"pointer", marginBottom:12, userSelect:"none" }}
              >
                <div style={{ width:18, height:18, borderRadius:4, border:`2px solid ${itemForm.is_auto_debit?C.amber:"var(--faint)"}`, background:itemForm.is_auto_debit?C.amber:"var(--card)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                  {itemForm.is_auto_debit && <Icon name="check" size={12} strokeWidth={3} color="#fff" />}
                </div>
                <div>
                  <div style={{ fontWeight:600, fontSize:13, color:itemForm.is_auto_debit?C.amber:C.text, display:"inline-flex", alignItems:"center", gap:5 }}><Icon name="warning" size={13} /> Auto Debit</div>
                  <div style={{ fontSize:11, color:C.muted }}>Mark as automatic payment</div>
                </div>
              </div>

              <div style={{ display:"flex", gap:8 }}>
                <button className="btn-primary" onClick={handleAddItem} disabled={saving} style={{ flex:1 }}>
                  {saving ? "Adding..." : "Add Item"}
                </button>
                <button className="btn-secondary" onClick={() => setShowItemForm(false)}>Cancel</button>
              </div>
            </div>
          )}

          {/* Checklist items */}
          <ExtraPaid fmt={v => fmt(v)} toCAD={v => money.toCAD(v)} refreshKey={checklist}
            onChanged={() => onPlannerChanged()} />
          {checklist.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon"><Icon name="list-checks" size={40} strokeWidth={1.5} /></div>
              <div style={{ fontWeight:600, color:"var(--faint)", fontSize:15, marginBottom:6 }}>No payments yet</div>
              <div style={{ fontSize:13, color:"var(--faint)" }}>
                Add what you pay every month under Set up, and your cards and loans under Debts. They'll show here.
              </div>
            </div>
          ) : (
            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, overflow:"hidden", boxShadow:"0 1px 3px rgba(0,0,0,0.04)" }}>
              {/* Progress bar */}
              <div style={{ padding:"14px 18px", borderBottom:`1px solid ${C.border}` }}>
                <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, marginBottom:6, fontWeight:600 }}>
                  <span style={{ color:C.muted }}>Progress</span>
                  <span style={{ color:completedItems===checklist.length?C.green:C.blue }}>{completedItems}/{checklist.length} complete</span>
                </div>
                <div style={{ background:"var(--subtle2)", borderRadius:100, height:6, overflow:"hidden" }}>
                  <div style={{ height:"100%", borderRadius:100, background:completedItems===checklist.length?C.green:C.blue, width:`${checklist.length>0?(completedItems/checklist.length)*100:0}%`, transition:"width 0.6s" }} />
                </div>
              </div>

              {/* Show: all / bills / cards & loans */}
              <div style={{ display:"flex", gap:6, flexWrap:"wrap", alignItems:"center", padding:"10px 18px", borderBottom:`1px solid ${C.border}` }}>
                {[["all", "All"], ["bills", "Bills"], ["debts", "Cards & loans"]].map(([id, label]) => (
                  <button key={id} onClick={() => setPayFilter(id)} aria-pressed={payFilter === id} style={{
                    fontSize:12, fontWeight:600, padding:"5px 12px", borderRadius:20, cursor:"pointer", fontFamily:"inherit",
                    background: payFilter === id ? "var(--accent-bg)" : "transparent", color: payFilter === id ? "var(--accent-text)" : C.text,
                    border:`1px solid ${payFilter === id ? "var(--accent)" : C.border}` }}>{label}</button>
                ))}
              </div>

              {/* Groups sorted by due day */}
              {(() => {
                const today    = new Date().getDate();
                const isDebt   = i => i.category === "debt_min" || i.category === "debt_extra";
                const shown    = checklist.filter(i => payFilter === "all" || (payFilter === "debts" ? isDebt(i) : !isDebt(i)));
                // One list by due date: red until it's paid, then green.
                // Everything sorts by its exact due day.
                const dayKey = i => i.due_day || 99;
                const sorted   = [...shown].sort((a, b) => dayKey(a) - dayKey(b));
                if (!sorted.length) return <div style={{ padding:"18px", fontSize:13, color:C.muted }}>Nothing to pay here.</div>;
                const groups = [{ label:"all", items:sorted }];
                // Totals for what's shown (money going out; income is in the summary above).
                const outs = sorted.filter(i => i.category !== "income");
                const amt = i => parseFloat(i.is_completed && i.paid_amount ? i.paid_amount : i.amount) || 0;
                const total = outs.reduce((t, i) => t + amt(i), 0);
                const paidTotal = outs.filter(i => i.is_completed).reduce((t, i) => t + amt(i), 0);
                const footer = outs.length > 0 && (
                  <div style={{ display:"flex", justifyContent:"space-between", gap:10, flexWrap:"wrap", padding:"12px 18px", borderTop:`1px solid ${C.border}`, background:"var(--subtle)" }}>
                    <span style={{ fontSize:13, fontWeight:700, color:C.text }}>
                      Total{payFilter === "bills" ? " bills" : payFilter === "debts" ? " cards & loans" : ""} · {outs.length} item{outs.length === 1 ? "" : "s"}
                    </span>
                    <span style={{ fontSize:13, color:C.muted }}>
                      <strong style={{ color:"var(--pos-text)" }}>{fmt(paidTotal)} paid</strong> · <strong style={{ color:"#e11d48" }}>{fmt(total - paidTotal)} to pay</strong> · <strong style={{ color:C.text, fontSize:14 }}>{fmt(total)}</strong>
                    </span>
                  </div>
                );

                return <>{groups.map(group => (
                  <div key={group.label}>
                    {group.items.map((item, idx) => (
                      <div key={item.id} style={{ display:"flex", alignItems:"center", gap:12, padding:"13px 18px",
                        borderBottom:idx<group.items.length-1?`1px solid ${item.is_completed?"var(--pos-border)":"var(--neg-border)"}`:"none",
                        borderLeft:`4px solid ${item.is_completed?"#059669":"#e11d48"}`,
                        background:item.is_completed?"var(--pos-bg)":"var(--neg-bg)", transition:"background 0.15s" }}>
                        {/* Label */}
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ fontWeight:600, fontSize:13, color:item.is_completed?C.muted:C.text, textDecoration:item.is_completed?"line-through":"none", letterSpacing:"-0.1px", display:"flex", alignItems:"center", gap:5 }}>
                            {item.is_auto_debit && <Icon name="warning" size={13} color={C.amber} />}
                            {stripEmoji(item.label)}
                          </div>
                          <div style={{ display:"flex", gap:8, marginTop:2, flexWrap:"wrap" }}>
                            <span style={{ fontSize:10, fontWeight:600, color:C.muted, background:"var(--bg)", padding:"1px 6px", borderRadius:4, border:`1px solid ${C.border}`, display:"inline-flex", alignItems:"center", gap:4 }}>
                              <Icon name={CATEGORY_ICONS[item.category]} size={10} />
                              {CATEGORY_LABELS[item.category]}
                            </span>
                            {item.is_completed && item.paid_amount && parseFloat(item.paid_amount) !== parseFloat(item.amount) && (
                              <span style={{ fontSize:10, fontWeight:700, color:"var(--pos-text)" }}>Paid {fmt(item.paid_amount)}</span>
                            )}
                            {item.due_day && !item.is_completed && (() => {
                              // The exact due date; cards and loans add a tip to pay 3 days before.
                              const y = currentPlan ? currentPlan.year : new Date().getFullYear();
                              const m = currentPlan ? currentPlan.month - 1 : new Date().getMonth();
                              const due = new Date(y, m, Math.min(item.due_day, new Date(y, m + 1, 0).getDate()), 12);
                              const now = new Date(); now.setHours(12, 0, 0, 0);
                              const left = Math.round((due - now) / 864e5);
                              const short = d => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
                              const tip = item.pay_by && isDebt(item) && left > 3 ? new Date(`${item.pay_by}T12:00:00`) : null;
                              return (
                                <span style={{ fontSize:11, fontWeight:700, color:left < 0 ? "#e11d48" : left <= 3 ? "#d97706" : C.muted }}>
                                  Due {short(due)}{left < 0 ? ` (${-left} day${left === -1 ? "" : "s"} overdue)` : left === 0 ? " (today)" : ` (${left} day${left === 1 ? "" : "s"})`}
                                  {tip && <span style={{ fontWeight:600, color:C.muted }}> · better to pay by {short(tip)}</span>}
                                </span>
                              );
                            })()}
                          </div>
                        </div>

                        {/* Amount */}
                        {item.amount && (
                          <div style={{ fontWeight:700, fontSize:14, color:item.is_completed?C.muted:C.text, flexShrink:0, letterSpacing:"-0.3px" }}>
                            {fmt(item.amount, item)}
                          </div>
                        )}

                        {/* Paid / undo */}
                        <button onClick={() => handleToggle(item.id)}
                          className={item.is_completed ? "btn-secondary" : "btn-primary"}
                          style={{ padding:"6px 12px", fontSize:12, flexShrink:0, display:"inline-flex", alignItems:"center", gap:4 }}>
                          {item.is_completed ? "Undo" : <><Icon name="check" size={13} strokeWidth={2.5} /> Paid</>}
                        </button>

                        {/* Delete: only one-offs added by hand; the rest come from Set up and your debts */}
                        {!item.recurring_item && !item.linked_debt && item.category !== "savings" && (
                          <button onClick={() => handleDeleteItem(item.id)} style={{ background:"transparent", border:"none", color:"var(--faint)", cursor:"pointer", fontSize:14, padding:"2px 6px", borderRadius:4, flexShrink:0, display:"inline-flex" }} aria-label="Delete item">
                            <Icon name="x" size={15} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ))}{footer}</>;
              })()}
            </div>
          )}
        </>
      )}

      {/* ════════════════════════════════════
          TAB — RECURRING PAYMENTS
      ════════════════════════════════════ */}
      {activeTab === "payments" && planMonth === "hours" && (
        <PayHours fmt={fmt} showMsg={showMsg} onChanged={onPlannerChanged} onOpenSetup={() => setPlanMonth("setup")} />
      )}

      {activeTab === "payments" && planMonth === "setup" && (
        <RecurringTab
          recurring={recurring}
          debts={debts}
          emergencyFund={emergencyFund}
          addRecurring={addRecurring}
          updateRecurring={updateRecurring}
          deleteRecurring={deleteRecurring}
          fmt={fmt}
          showMsg={showMsg}
          unit={money.unit}
          setUnit={setUnit}
          getRate={getRate}
        />
      )}

      {/* ════════════════════════════════════
          TAB 3 — EMERGENCY FUND
      ════════════════════════════════════ */}
      {activeTab === "limits" && (
        <SpendingLimits fmt={v => fmt(Math.round(parseFloat(v) || 0)).replace(/\.00$/, "")} currency={currency} getRate={getRate} />
      )}

      {activeTab === "fund" && (
        <>
          {emergencyFund ? (
            <div className="card">
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:20, flexWrap:"wrap", gap:10 }}>
                <div className="card-title"><IconLabel name="shield" size={16}>Emergency Fund</IconLabel></div>
                {!emergencyFund.linked?.length && (
                <button className="btn-primary" style={{ padding:"7px 16px", fontSize:12, display:"inline-flex", alignItems:"center", gap:5 }} onClick={() => { setFundBalance(money.fromCAD(emergencyFund.current_balance)); setEditingFund(true); }}>
                  <Icon name="pencil" size={12} /> Update Balance
                </button>
                )}
              </div>

              <div style={{ background:emergencyFund.is_funded?"var(--pos-bg)":"var(--warn-bg)", border:`1px solid ${emergencyFund.is_funded?"var(--pos-border)":"var(--warn-border)"}`, borderRadius:10, padding:"14px 16px", marginBottom:20, display:"flex", gap:12, alignItems:"flex-start" }}>
                <Icon name={emergencyFund.is_funded ? "party" : "target"} size={26} color={emergencyFund.is_funded ? C.green : C.amber} />
                <div style={{ minWidth:0 }}>
                  <div style={{ fontWeight:700, fontSize:14, color:emergencyFund.is_funded?C.green:C.amber, marginBottom:3, wordBreak:"break-word" }}>
                    {emergencyFund.is_funded ? "Emergency fund fully funded!" : `${fmt(parseFloat(emergencyFund.target_amount)-parseFloat(emergencyFund.current_balance))} to go`}
                  </div>
                  <div style={{ fontSize:12, color:C.muted }}>
                    {emergencyFund.is_funded ? "All extra income now goes to avalanche target" : `Contributing ${fmt(emergencyFund.monthly_contribution)}/month`}
                  </div>
                </div>
              </div>

              <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(120px,1fr))", gap:12, marginBottom:20 }}>
                {[
                  { label:"Current Balance", value:fmt(emergencyFund.current_balance),     color:C.green },
                  { label:"Target",          value:fmt(emergencyFund.target_amount),       color:C.text  },
                  { label:"Monthly Contrib", value:fmt(emergencyFund.monthly_contribution), color:C.blue  },
                ].map(s => (
                  <div key={s.label} style={{ background:"var(--subtle)", borderRadius:10, padding:"14px 12px", border:"1px solid var(--subtle2)", textAlign:"center" }}>
                    <div style={{ fontSize:10, color:C.muted, fontWeight:600, textTransform:"uppercase", letterSpacing:"0.5px", marginBottom:6 }}>{s.label}</div>
                    <div style={{ fontWeight:800, fontSize:16, color:s.color, letterSpacing:"-0.5px", wordBreak:"break-word" }}>{s.value}</div>
                  </div>
                ))}
              </div>

              <div style={{ marginBottom:16 }}>
                <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, marginBottom:6, fontWeight:600, flexWrap:"wrap", gap:4 }}>
                  <span style={{ color:C.muted }}>{fmt(emergencyFund.current_balance)} of {fmt(emergencyFund.target_amount)}</span>
                  <span style={{ color:emergencyFund.is_funded?C.green:C.amber }}>{emergencyFund.progress_percent}%</span>
                </div>
                <div style={{ background:"var(--subtle2)", borderRadius:100, height:12, overflow:"hidden" }}>
                  <div style={{ height:"100%", borderRadius:100, background:emergencyFund.is_funded?C.green:`linear-gradient(90deg, ${C.amber}, ${C.green})`, width:`${emergencyFund.progress_percent}%`, transition:"width 0.6s" }} />
                </div>
                {!emergencyFund.is_funded && (
                  <div style={{ fontSize:11, color:C.muted, marginTop:6 }}>
                    {fmt(parseFloat(emergencyFund.target_amount)-parseFloat(emergencyFund.current_balance))} remaining to reach goal
                  </div>
                )}
              </div>

              {!emergencyFund.is_funded && emergencyFund.forecast && (
                <div style={{ background:"var(--accent-bg)", border:"1px solid var(--accent-border)", borderRadius:8, padding:"10px 14px", marginBottom:16, fontSize:12, color:C.blue, fontWeight:500 }}>
                  <Icon name="lightbulb" size={13} style={{ marginRight:6, verticalAlign:"-2px" }} />By your plan you'll reach your goal around{" "}
                  <strong>{new Date(`${emergencyFund.forecast.date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</strong>
                  {" "}({emergencyFund.forecast.months} month{emergencyFund.forecast.months === 1 ? "" : "s"})
                  <div style={{ fontWeight:400, color:C.muted, marginTop:4 }}>
                    {emergencyFund.forecast.deposits} deposits on their real dates
                    {parseFloat(emergencyFund.forecast.bonus) > 0 ? `, including ${fmt(emergencyFund.forecast.bonus)} from bonus paycheques` : ""}.
                    {" "}Growth and interest not counted.
                  </div>
                </div>
              )}
              {!emergencyFund.is_funded && !emergencyFund.forecast && parseFloat(emergencyFund.monthly_contribution) > 0 && (
                <div style={{ background:"var(--accent-bg)", border:"1px solid var(--accent-border)", borderRadius:8, padding:"10px 14px", marginBottom:16, fontSize:12, color:C.blue, fontWeight:500 }}>
                  <Icon name="lightbulb" size={13} style={{ marginRight:6, verticalAlign:"-2px" }} />At {fmt(emergencyFund.monthly_contribution)}/month you'll reach your goal in{" "}
                  <strong>
                    {Math.ceil((parseFloat(emergencyFund.target_amount)-parseFloat(emergencyFund.current_balance))/parseFloat(emergencyFund.monthly_contribution))} months
                  </strong>
                </div>
              )}

              <FundAccounts fund={emergencyFund} fmt={fmt} onChange={ids => updateEmergencyFund({ linked_ids: ids }).then(() => showMsg("Emergency fund updated!")).catch(() => showMsg("Couldn't update the emergency fund"))} />

              {editingFund && (
                <div style={{ background:"var(--bg)", borderRadius:10, padding:14, border:"1px solid var(--border)", marginTop:8 }}>
                  <div style={{ fontWeight:700, fontSize:13, marginBottom:10, display:"flex", justifyContent:"space-between", gap:8, flexWrap:"wrap" }}>
                    Update Balance
                    <UnitSelect unit={money.unit} onChange={setUnit} getRate={getRate} />
                  </div>
                  <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                    <input style={{ ...inputStyle, flex:1, minWidth:120 }} type="number" inputMode="decimal" placeholder="New balance..." value={fundBalance} onChange={e => setFundBalance(e.target.value)} />
                    <button className="btn-primary" onClick={handleUpdateFund} style={{ padding:"10px 20px" }}>Save</button>
                    <button className="btn-secondary" onClick={() => setEditingFund(false)}>Cancel</button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="empty-state">
              <div className="empty-icon"><Icon name="shield" size={40} strokeWidth={1.5} /></div>
              <div style={{ fontWeight:600, color:"var(--faint)", fontSize:15 }}>Loading emergency fund...</div>
            </div>
          )}
        </>
      )}

      {/* ── Confirm Modal ── */}
      {activeTab === "fund" && (
        <>
          <SavingsOverview fmt={v => fmt(Math.round(parseFloat(v) || 0)).replace(/\.00$/, "")} getRate={getRate} />
          <SavingsGoals fmt={v => fmt(Math.round(parseFloat(v) || 0)).replace(/\.00$/, "")} currency={currency} getRate={getRate} />
        </>
      )}

      {confirmItem && (
        <ChecklistConfirmModal
          item={confirmItem}
          debt={debts.find(d => d.id === confirmItem.linked_debt)}
          fmt={fmt}
          currency={currency}
          onConfirm={handleConfirm}
          onCancel={() => setConfirmItem(null)}
        />
      )}
    </>
  );
}

// The RDs/FDs/investment accounts that make up the emergency fund. When any are ticked, the fund's
// balance is what they're worth now and their deposits are its monthly amount.
function FundAccounts({ fund, fmt, onChange }) {
  const choices = fund.can_link || [];
  const linked = fund.linked || [];
  if (!choices.length) return null;
  const ids = choices.filter(c => c.linked).map(c => c.id);
  const toggle = id => onChange(ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id]);
  const byId = Object.fromEntries(linked.map(l => [l.id, l]));
  return (
    <div style={{ borderTop: "1px solid var(--subtle2)", paddingTop: 14, marginTop: 4 }}>
      <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>Made up of</div>
      <div style={{ fontSize: 12, color: "var(--muted2)", marginBottom: 10, lineHeight: 1.5 }}>
        Tick the deposits that are your emergency fund. Its balance becomes what they're worth today, and their deposits count as your monthly contribution.
      </div>
      {choices.map(c => {
        const l = byId[c.id];
        return (
          <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: "1px solid var(--subtle2)", cursor: "pointer", fontSize: 13 }}>
            <input type="checkbox" checked={c.linked} onChange={() => toggle(c.id)} />
            <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
              {c.name}<span style={{ color: "var(--muted2)" }}> · {{ rd: "RD", fd: "FD", portfolio: "Investment account" }[c.kind] || c.kind}{c.currency !== "CAD" ? ` · ${c.currency}` : ""}</span>
            </span>
            {l && (
              <span style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                <span style={{ fontWeight: 700 }}>{l.value_cad != null ? fmt(l.value_cad) : "rate needed"}</span>
                {parseFloat(l.per_month_cad) > 0 && <span style={{ display: "block", fontSize: 11, color: "var(--muted2)" }}>+{fmt(l.per_month_cad)}/month</span>}
              </span>
            )}
          </label>
        );
      })}
    </div>
  );
}
