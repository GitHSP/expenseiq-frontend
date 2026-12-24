import { useState } from "react";
import {
  PieChart, Pie, Cell, BarChart, Bar,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { CATEGORIES, MONTHS } from "../constants/categories";
import { isSameMonth }         from "../utils/helpers";
import YearTab from "../components/YearTab";
import TransitTab from "../components/TransitTab";
import { monthShare, useSharing } from "../utils/sharing";
import Icon, { CategoryIcon } from "../components/Icon";
import YourPlan from "../components/YourPlan";
import MonthRecap from "../components/MonthRecap";
import StatementBreakdown from "../components/StatementBreakdown";
import Insights from "../components/Insights";
import CardSpending from "../components/CardSpending";

const TOOLTIP_STYLE = {
  background:   "var(--card)",
  border:       "1px solid var(--border)",
  borderRadius: 8,
  color:        "var(--text)",
  fontSize:     12,
  fontFamily:   "'Inter', sans-serif",
  boxShadow:    "0 4px 12px rgba(0,0,0,0.08)",
};

const thStyle = {
  padding:"11px 14px", textAlign:"left", fontSize:11, fontWeight:700,
  textTransform:"uppercase", letterSpacing:"0.6px", color:"var(--muted)",
  borderBottom:"1px solid var(--border)", background:"var(--subtle)", whiteSpace:"nowrap",
};

const tdStyle = {
  padding:"11px 14px", fontSize:13, color:"var(--text)",
  borderBottom:"1px solid var(--subtle2)", verticalAlign:"middle",
};

export default function Analytics({ canTransit, refreshKey, expenses, incomes = [], formatAmount, getRate, currency }) {
  const now          = new Date();
  const currentMonth = now.getMonth();
  const currentYear  = now.getFullYear();

  const [page,          setPage]          = useState("spending");
  const [selectedCat,   setSelectedCat]   = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [sharing] = useSharing();                       // roommates' shares: totals are your share, as on the Dashboard

  const fmt = v => formatAmount
    ? formatAmount(parseFloat(v) || 0)
    : `$${(parseFloat(v) || 0).toFixed(2)}`;

  const thisMonthExp = expenses.filter(e =>
    isSameMonth(e.date, currentMonth, currentYear)
  );

  const catSpend = CATEGORIES.map(cat => {
    const spent  = thisMonthExp
      .filter(e => e.category === cat.name)
      .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
    return { ...cat, spent };
  }).filter(c => c.spent > 0);

  const pieData = catSpend.map(c => ({
    name:  c.name,
    value: parseFloat(c.spent.toFixed(2)),
    color: c.color,
  }));

  const monthlyData = MONTHS.map((m, i) => ({
    name:   m.slice(0, 3),
    month:  i,
    amount: parseFloat(
      expenses
        .filter(e => isSameMonth(e.date, i, currentYear))
        .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0)
        .toFixed(2)
    ),
  }));

  const catExpenses   = selectedCat
    ? thisMonthExp.filter(e => e.category === selectedCat)
    : [];

  const monthExpenses = selectedMonth !== null
    ? expenses
        .filter(e => isSameMonth(e.date, selectedMonth, currentYear))
        .sort((a, b) => new Date(b.date) - new Date(a.date))
    : [];

  const totalMonthExp = monthExpenses.reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

  function handlePieClick(data) {
    if (!data) return;
    const name = data.name || data?.payload?.name;
    setSelectedCat(prev => prev === name ? null : name);
    setSelectedMonth(null);
  }

  function handleBarClick(data) {
    if (!data || data.month === undefined) return;
    setSelectedMonth(prev => prev === data.month ? null : data.month);
    setSelectedCat(null);
  }

  return (
    <>
      <div style={{ marginBottom:28 }}>
        <div className="page-title">Analytics</div>
        <div className="page-sub">{page === "plan" ? "When your debts are done, and how the cards get paid" : page === "insights" ? "Cash flow, interest, subscriptions and trends" : page === "year" ? "What came in, what went out and what you kept" : page === "transit" ? "What your PRESTO trips cost" : page === "cards" ? "What was bought on your credit cards" : "Where the money went. Tap a chart to see the transactions"}</div>
      </div>

      <div style={{ display:"inline-flex", flexWrap:"wrap", gap:4, marginBottom:20, background:"var(--card)", border:"1px solid var(--border)", borderRadius:10, padding:4 }}>
        {[["spending", "Spending"], ["year", "Year"], ["cards", "Cards"], ["plan", "Debt plan"], ["insights", "Insights"], ...(canTransit ? [["transit", "Transit"]] : [])].map(([id, label]) => (
          <button key={id} onClick={() => setPage(id)} style={{
            background: page === id ? "var(--accent)" : "transparent", color: page === id ? "var(--accent-ink)" : "var(--muted)",
            border:"none", borderRadius:7, padding:"7px 13px", fontWeight:600, fontSize:13, cursor:"pointer", fontFamily:"inherit",
          }}>{label}</button>
        ))}
      </div>

      {page === "year" && <YearTab refreshKey={refreshKey} fmt={fmt} />}
      {page === "transit" && canTransit && <TransitTab fmt={fmt} />}
      {page === "cards" && <CardSpending fmt={v => (formatAmount ? formatAmount(parseFloat(v) || 0) : `$${(parseFloat(v) || 0).toFixed(2)}`)} />}
      {page === "plan" && <YourPlan formatAmount={formatAmount} getRate={getRate} currency={currency} />}
      {page === "insights" && <Insights refreshKey={refreshKey} fmt={v => (formatAmount ? formatAmount(parseFloat(v) || 0) : `$${(parseFloat(v) || 0).toFixed(2)}`)} />}
      {page === "spending" && <>
      {/* ── This month against last month ── */}
      {(() => {
        const sum = list => list.reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
        const lastM = currentMonth === 0 ? 11 : currentMonth - 1, lastY = currentMonth === 0 ? currentYear - 1 : currentYear;
        // Your share, as the Dashboard's Spending shows it: roommates' money toward the bills comes off.
        const thisM = monthShare(sharing, incomes, currentMonth, currentYear, sum(thisMonthExp));
        const lastM_ = monthShare(sharing, incomes, lastM, lastY, sum(expenses.filter(e => isSameMonth(e.date, lastM, lastY))));
        const thisTotal = thisM.own, lastTotal = lastM_.own;
        const roommates = m => (m.sharedTotal > 0 && !m.atShare
          ? <div style={{ fontSize:11, color:"var(--muted2)", marginTop:2 }}>your share · roommates paid {fmt(m.sharedTotal)}</div> : null);
        const biggest = [...catSpend].sort((a, b) => b.spent - a.spent)[0];
        return (
          <div className="card" style={{ marginBottom:16, display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(150px, 1fr))", gap:12 }}>
            <div>
              <div style={{ fontSize:12, fontWeight:600, color:"var(--muted2)" }}>{MONTHS[currentMonth]} so far</div>
              <div style={{ fontSize:24, fontWeight:800 }}>{fmt(thisTotal)}</div>
              {roommates(thisM)}
            </div>
            <div>
              <div style={{ fontSize:12, fontWeight:600, color:"var(--muted2)" }}>All of {MONTHS[lastM]}</div>
              <div style={{ fontSize:24, fontWeight:800, color:"var(--muted)" }}>{fmt(lastTotal)}</div>
              {roommates(lastM_)}
            </div>
            {biggest && <div>
              <div style={{ fontSize:12, fontWeight:600, color:"var(--muted2)" }}>Most on</div>
              <div style={{ fontSize:16, fontWeight:700, display:"flex", alignItems:"center", gap:6 }}><CategoryIcon cat={biggest} size={22} /> {biggest.name} · {fmt(biggest.spent)}</div>
            </div>}
          </div>
        );
      })()}

      {/* ── One month from the statements, every account ── */}
      <StatementBreakdown fmt={v => (formatAmount ? formatAmount(parseFloat(v) || 0) : `$${(parseFloat(v) || 0).toFixed(2)}`)} />

      {/* ── Charts ── */}
      <div className="charts-grid">
        {/* Pie */}
        <div className="card" style={{ outline: selectedCat ? "2px solid var(--accent)" : "none", outlineOffset:2 }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
            <div className="card-title">Category Breakdown</div>
            {selectedCat && <button onClick={() => setSelectedCat(null)} style={{ background:"transparent", border:"none", color:"var(--accent-text)", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit", display:"inline-flex", alignItems:"center", gap:4 }}><Icon name="x" size={13} /> Clear</button>}
          </div>
          {selectedCat && (
            <div style={{ background:"var(--accent-bg)", border:"1px solid var(--accent-border)", borderRadius:8, padding:"8px 12px", marginBottom:12, fontSize:12, color:"var(--accent-text)", fontWeight:600, display:"flex", alignItems:"center", gap:6 }}>
              <Icon name="chart" size={13} /> Showing: {selectedCat} — click again to deselect
            </div>
          )}
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={pieData} cx="50%" cy="50%" outerRadius={95} dataKey="value" onClick={handlePieClick} style={{ cursor:"pointer" }}
                label={({ percent }) => percent > 0.05 ? `${(percent*100).toFixed(0)}%` : ""}
              >
                {pieData.map((e, i) => (
                  <Cell key={i} fill={e.color} opacity={selectedCat && selectedCat !== e.name ? 0.3 : 1} stroke={selectedCat === e.name ? "var(--text)" : "none"} strokeWidth={selectedCat === e.name ? 2 : 0} />
                ))}
              </Pie>
              <Tooltip formatter={v => fmt(v)} contentStyle={TOOLTIP_STYLE} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Bar */}
        <div className="card" style={{ outline: selectedMonth !== null ? "2px solid var(--accent)" : "none", outlineOffset:2 }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
            <div className="card-title">Year Overview {currentYear}</div>
            {selectedMonth !== null && <button onClick={() => setSelectedMonth(null)} style={{ background:"transparent", border:"none", color:"var(--accent-text)", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"inherit", display:"inline-flex", alignItems:"center", gap:4 }}><Icon name="x" size={13} /> Clear</button>}
          </div>
          {selectedMonth !== null && (
            <div style={{ background:"var(--accent-bg)", border:"1px solid var(--accent-border)", borderRadius:8, padding:"8px 12px", marginBottom:12, fontSize:12, color:"var(--accent-text)", fontWeight:600, display:"flex", alignItems:"center", gap:6 }}>
              <Icon name="calendar" size={13} /> Showing: {MONTHS[selectedMonth]} — click again to deselect
            </div>
          )}
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={monthlyData} onClick={d => d?.activePayload && handleBarClick(d.activePayload[0]?.payload)} style={{ cursor:"pointer" }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="name" tick={{ fill:"var(--faint2)", fontSize:11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill:"var(--faint2)", fontSize:10 }} axisLine={false} tickLine={false} width={64} tickFormatter={v => fmt(v).replace(/\.\d+$/, "")} />
              <Tooltip formatter={v => [fmt(v), "Expenses"]} contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="amount" radius={[5,5,0,0]}>
                {monthlyData.map((entry, i) => (
                  <Cell key={i} fill="#3b82f6" fillOpacity={selectedMonth === entry.month || (selectedMonth === null && i === currentMonth) ? 1 : 0.3} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── Detail table ── */}
      {(selectedCat || selectedMonth !== null) && (
        <div style={{ background:"var(--card)", border:"1px solid var(--border)", borderRadius:12, overflow:"hidden", marginBottom:20, boxShadow:"0 4px 16px rgba(0,0,0,0.06)" }}>
          <div style={{ padding:"16px 20px", borderBottom:"1px solid var(--subtle2)", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <div>
              <div style={{ fontWeight:800, fontSize:15, color:"var(--text)", letterSpacing:"-0.3px", display:"flex", alignItems:"center", gap:8 }}>
                {selectedCat
                  ? <><CategoryIcon cat={CATEGORIES.find(c => c.name === selectedCat)} size={26} /> {selectedCat} — This Month</>
                  : <><Icon name="calendar" size={16} /> {MONTHS[selectedMonth]} {currentYear}</>
                }
              </div>
              <div style={{ fontSize:12, color:"var(--muted)", marginTop:2 }}>
                {selectedCat
                  ? `${catExpenses.length} transactions · ${fmt(catExpenses.reduce((s,e) => s+(parseFloat(e.amount)||0),0))}`
                  : `${monthExpenses.length} transactions · ${fmt(totalMonthExp)}`
                }
              </div>
            </div>
            <button onClick={() => { setSelectedCat(null); setSelectedMonth(null); }} className="btn-secondary" style={{ padding:"7px 14px", fontSize:12, display:"inline-flex", alignItems:"center", gap:4 }}><Icon name="x" size={13} /> Close</button>
          </div>
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse" }}>
              <thead>
                <tr>
                  <th style={thStyle}>Date</th>
                  <th style={thStyle}>Title</th>
                  <th style={thStyle}>Category</th>
                  <th style={{ ...thStyle, textAlign:"right" }}>Amount</th>
                  <th style={thStyle}>Notes</th>
                </tr>
              </thead>
              <tbody>
                {(selectedCat ? catExpenses : monthExpenses).map((exp, idx) => {
                  const cat = CATEGORIES.find(c => c.name === exp.category);
                  return (
                    <tr key={exp.id} style={{ background: idx%2===0 ? "var(--card)" : "var(--subtle)" }}
                      onMouseEnter={e => e.currentTarget.style.background="var(--accent-bg)"}
                      onMouseLeave={e => e.currentTarget.style.background=idx%2===0?"var(--card)":"var(--subtle)"}
                    >
                      <td style={{ ...tdStyle, color:"var(--muted)", fontSize:12 }}>{exp.date}</td>
                      <td style={{ ...tdStyle, fontWeight:600 }}>{exp.title}</td>
                      <td style={tdStyle}>
                        <div style={{ display:"inline-flex", alignItems:"center", gap:6, background:cat?`${cat.color}12`:"var(--bg)", border:`1px solid ${cat?cat.color+"30":"var(--border)"}`, borderRadius:6, padding:"3px 10px", fontSize:11, fontWeight:600, color:cat?.color||"var(--muted)" }}>
                          <Icon name={cat?.icon || "package"} size={12} /> {exp.category}
                        </div>
                      </td>
                      <td style={{ ...tdStyle, textAlign:"right", fontWeight:700, color:"var(--text)" }}>-{fmt(exp.amount)}</td>
                      <td style={{ ...tdStyle, color:"var(--faint2)", fontSize:12 }}>{exp.notes||"—"}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ background:"var(--bg)" }}>
                  <td colSpan={3} style={{ ...tdStyle, fontWeight:700, borderTop:"1px solid var(--border)", borderBottom:"none" }}>
                    {(selectedCat ? catExpenses : monthExpenses).length} transactions
                  </td>
                  <td style={{ ...tdStyle, textAlign:"right", fontWeight:800, fontSize:15, color:"var(--text)", borderTop:"1px solid var(--border)", borderBottom:"none" }}>
                    -{fmt(selectedCat ? catExpenses.reduce((s,e)=>s+(parseFloat(e.amount)||0),0) : totalMonthExp)}
                  </td>
                  <td style={{ borderTop:"1px solid var(--border)", borderBottom:"none" }} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* ── How a month went: planned against paid ── */}
      <div style={{ marginTop:16 }}>
        <MonthRecap fmt={v => (formatAmount ? formatAmount(Math.round(parseFloat(v) || 0)) : `$${Math.round(parseFloat(v) || 0)}`).replace(/\.00$/, "")} />
      </div>
      </>}
    </>
  );
}