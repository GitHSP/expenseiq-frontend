import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";
import Icon from "./Icon";

// Invest page: what's safely free to invest each month (the Planner's plan, checked
// against what the statements show you spend), and what to weigh first.
// General information, not investment advice.
const num = v => parseFloat(v) || 0;
const eyebrow = { fontSize: 11, fontWeight: 600, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px" };
const monthName = ym => new Date(`${ym}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

function Line({ label, amount, fmt, sign = -1, strong }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "5px 0", fontSize: 13,
                  fontWeight: strong ? 700 : 400, borderTop: strong ? "1px solid var(--border)" : "none" }}>
      <span style={{ color: strong ? "var(--text)" : "var(--muted)" }}>{label}</span>
      <span>{sign < 0 ? "− " : ""}{fmt(Math.abs(num(amount)))}</span>
    </div>
  );
}

export default function InvestRoom({ fmt }) {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { financialPlannerAPI.getInvestRoom().then(setD).catch(() => {}); }, []);
  if (!d) return null;

  const safe = num(d.safe_monthly);
  const fund = d.emergency_fund;
  const highDebts = d.debts.filter(x => x.high);
  const [lo, hi] = d.market_range;

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div>
          <div style={eyebrow}>What you can afford to invest</div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>{fmt(safe)}<span style={{ fontSize: 14, fontWeight: 600, color: "var(--muted2)" }}> a month</span></div>
          <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 2 }}>
            {safe > 0
              ? `Free in ${monthName(d.month)} after every planned bill, saving and debt payment${d.by_statements ? ", and checked against what you really spend" : ""}.`
              : `Nothing is free in ${monthName(d.month)} once the bills, savings and debt payments are paid.`}
          </div>
        </div>
        <button className="btn-ghost" onClick={() => setOpen(o => !o)} aria-expanded={open}
          style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}>
          How <Icon name={open ? "chevron-up" : "chevron-down"} size={13} />
        </button>
      </div>

      {open && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16, marginTop: 12 }}>
          <div>
            <div style={{ ...eyebrow, marginBottom: 4 }}>By your Planner</div>
            <Line label="Pay" amount={d.income} fmt={fmt} sign={1} />
            <Line label="Bills" amount={d.by_plan.bills} fmt={fmt} />
            {num(d.by_plan.savings) > 0 && <Line label="Savings" amount={d.by_plan.savings} fmt={fmt} />}
            <Line label="Debt payments" amount={d.by_plan.debt_payments} fmt={fmt} />
            {num(d.by_plan.debt_extra) > 0 && <Line label="Extra on debts" amount={d.by_plan.debt_extra} fmt={fmt} />}
            <Line label="Left" amount={d.by_plan.left} fmt={fmt} sign={num(d.by_plan.left) < 0 ? -1 : 1} strong />
          </div>
          {d.by_statements && (
            <div>
              <div style={{ ...eyebrow, marginBottom: 4 }}>By your statements ({d.by_statements.months.length} months)</div>
              <Line label="Pay" amount={d.income} fmt={fmt} sign={1} />
              <Line label="What you really spend (card purchases too)" amount={d.by_statements.spending} fmt={fmt} />
              {num(d.by_statements.loan_payments) > 0 && <Line label="Loan payments" amount={d.by_statements.loan_payments} fmt={fmt} />}
              <Line label="Left" amount={d.by_statements.left} fmt={fmt} sign={num(d.by_statements.left) < 0 ? -1 : 1} strong />
            </div>
          )}
          <div style={{ fontSize: 12, color: "var(--muted2)", gridColumn: "1 / -1" }}>
            The lower of the two is the safe figure, so a month that costs more than planned doesn't come out of savings.
            {d.bonus_paycheque && ` Next month has an extra paycheque (${fmt(d.bonus_paycheque)}); it isn't counted here, it's a bonus.`}
            {d.by_statements && num(d.by_statements.left) < num(d.by_plan.left) && " Your statements show more going out than the Planner plans for, so the gap is usually spending that isn't in the Planner yet."}
          </div>
        </div>
      )}

      {(d.weigh_first.length > 0 || highDebts.length > 0) && (
        <div style={{ marginTop: 14 }}>
          <div style={{ ...eyebrow, marginBottom: 6 }}>Worth weighing first</div>
          {fund && !fund.funded && (
            <div style={{ display: "flex", gap: 8, fontSize: 13, padding: "6px 0" }}>
              <Icon name="shield" size={15} color="#d97706" style={{ marginTop: 2 }} />
              <span>Emergency fund is at <b>{fmt(num(fund.balance))}</b> of {fmt(num(fund.target))} ({Math.round(fund.percent || 0)}%).
                Money you invest can be down just when you need it, so a full fund usually comes first.</span>
            </div>
          )}
          {highDebts.length > 0 && (
            <div style={{ display: "flex", gap: 8, fontSize: 13, padding: "6px 0" }}>
              <Icon name="credit-card" size={15} color="#d97706" style={{ marginTop: 2 }} />
              <span>
                {fmt(num(d.high_rate_debt))} owed at rates above 8%:{" "}
                {highDebts.map((x, i) => <span key={x.name}>{i ? ", " : ""}{x.name} <b>{num(x.rate)}%</b></span>)}.
                {" "}Paying one off saves its rate for certain; broad stock index funds have returned roughly {lo}–{hi}% a year
                over long periods, with big drops along the way and no guarantee.
              </span>
            </div>
          )}
        </div>
      )}

      <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 10 }}>
        General information from your own numbers, not investment advice.
      </div>
    </div>
  );
}
