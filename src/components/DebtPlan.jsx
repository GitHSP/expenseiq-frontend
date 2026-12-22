import AuroraChart from "./AuroraChart";

// A debt plan under Aurora's reply. The server builds every number (backend
// assistant/debt_plan.py) from the Planner's balances, rates and payments; this
// only lays it out. Status colours always come with words, never colour alone.

const GOOD = "#059669", WARN = "#d97706";
const NUM = { fontVariantNumeric: "tabular-nums" };
const n = v => Number(v) || 0;
const money = (v, cents = false) => {
  const x = n(v);
  return `${x < 0 ? "-" : ""}$${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
};
const short = m => (m && /\d{4}$/.test(m) ? m.replace(/ (\d{2})(\d{2})$/, " '$2") : m || "—");

function Section({ title, aside, children }) {
  return (
    <section style={{ borderTop: "1px solid var(--border)", paddingTop: 12, marginTop: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
        <h4 style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: "var(--muted)" }}>{title}</h4>
        {aside && <span style={{ fontSize: 11, color: "var(--muted)" }}>{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Tile({ label, value, sub, tone }) {
  return (
    <div style={{ padding: "10px 12px", borderRadius: 10, background: "var(--bg)", border: "1px solid var(--border)", minWidth: 0 }}>
      <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", color: "var(--muted)" }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: tone || "var(--text)", marginTop: 2, letterSpacing: -0.3, ...NUM }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 1, ...NUM }}>{sub}</div>}
    </div>
  );
}

const th = { textAlign: "right", padding: "6px 0 6px 10px", color: "var(--muted)", fontWeight: 600, fontSize: 11,
             borderBottom: "1px solid var(--border)", whiteSpace: "nowrap" };
const td = { textAlign: "right", padding: "6px 0 6px 10px", color: "var(--text)", borderBottom: "1px solid var(--border)", whiteSpace: "nowrap" };

export default function DebtPlan({ plan: p }) {
  if (!p?.ok) return null;
  const t = p.target;
  const sooner = n(t.months_sooner);
  const shortBy = p.spare_per_month !== null && p.spare_per_month !== undefined && n(p.spare_per_month) < 0 ? -n(p.spare_per_month) : 0;
  const status = sooner > 0
    ? { text: `${sooner} months sooner`, color: GOOD }
    : { text: "Needs extra money", color: WARN };
  const chart = { ...p.chart, title: `${t.name} balance: minimums only vs your plan`,
                  note: "From your Planner's balances, rates and payments, with interest. New card spending isn't counted." };

  return (
    <article className="aurora-chart" aria-label={`Debt plan: ${t.name}`}
      style={{ margin: "12px 0 4px", padding: 16, border: "1px solid var(--border)", borderRadius: 14,
               background: "var(--card)", boxShadow: "0 1px 3px var(--shadow)", minWidth: 0 }}>

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: "var(--muted)" }}>Debt plan</div>
          <div style={{ fontSize: 17, fontWeight: 700, color: "var(--text)", marginTop: 2 }}>{p.first.join(" → ")} first, from {p.starts}</div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 1 }}>
            Minimums on everything · {p.extra ? `${money(p.extra, true)}/mo extra` : "no spare money yet"}
            {(p.steps || []).map(x => ` → ${money(x.extra, true)} from ${x.from}`).join("")} · freed-up payments roll in
          </div>
        </div>
        <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", color: status.color, padding: "4px 10px", borderRadius: 999,
                       background: `color-mix(in srgb, ${status.color} 12%, transparent)` }}>{status.text}</span>
      </div>

      {/* Key numbers */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8, marginTop: 12 }}>
        <Tile label={`${t.name} paid off`} value={short(t.paid_off_plan)} sub={`Minimums only: ${short(t.paid_off_minimums_only)}`}
              tone={sooner > 0 ? GOOD : undefined} />
        <Tile label="Interest saved" value={p.interest_saved > 0 ? `${p.interest_saved_at_least ? "At least " : ""}${money(p.interest_saved)}` : "—"}
              sub={`Total interest ${money(p.interest_plan)}`} />
        <Tile label="Debt-free" value={short(p.debt_free_plan)}
              sub={p.debt_free_minimums_only ? `Minimums only: ${short(p.debt_free_minimums_only)}` : "Minimums only: never (some cards)"} />
        <Tile label="Monthly to debts" value={money(p.minimums_per_month + n(p.extra), true)}
              sub={p.extra ? `${money(p.minimums_per_month, true)} minimums + ${money(p.extra, true)}` : "Minimums only"} />
      </div>

      {/* Gap to close first */}
      {shortBy > 0 && (
        <div role="note" style={{ marginTop: 10, padding: "8px 10px", borderRadius: 10, fontSize: 12, lineHeight: 1.45, color: "var(--text)",
                                  background: `color-mix(in srgb, ${WARN} 10%, transparent)`, border: `1px solid color-mix(in srgb, ${WARN} 35%, transparent)` }}>
          <strong style={{ color: WARN }}>Gap first:</strong> about {money(shortBy, true)} a month is missing after bills, living costs and minimums.
          Closing it comes before any extra.
        </div>
      )}

      {/* Chart */}
      <Section title="Balance over time">
        <AuroraChart chart={chart} bare />
      </Section>

      {/* Each debt */}
      <Section title="Each debt" aside="in payoff order">
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, ...NUM }}>
            <thead><tr>
              <th style={{ ...th, textAlign: "left", paddingLeft: 0 }}>Debt</th>
              <th style={th}>Owed</th><th style={th}>Rate</th><th style={th}>Min</th>
              <th style={th}>Min only</th><th style={th}>Plan</th>
            </tr></thead>
            <tbody>
              {p.debts.map(d => {
                const better = d.plan && d.minimums_only && d.plan !== d.minimums_only;
                return (
                  <tr key={d.name}>
                    <td style={{ ...td, textAlign: "left", paddingLeft: 0, fontWeight: d.first ? 700 : 500, whiteSpace: "normal" }}>
                      {d.name}{d.first && <span style={{ fontSize: 10, color: "var(--muted)", fontWeight: 600 }}> · first</span>}
                    </td>
                    <td style={td}>{money(d.balance)}</td>
                    <td style={td}>{d.rate_pct}%</td>
                    <td style={td}>{money(d.minimum)}</td>
                    <td style={{ ...td, color: "var(--muted)" }}>{short(d.minimums_only)}</td>
                    <td style={{ ...td, fontWeight: better ? 700 : 500, color: better ? GOOD : "var(--text)" }}>{short(d.plan)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>

      {/* Milestones */}
      <Section title="Milestones">
        <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {p.milestones.map((m, i) => (
            <li key={i} style={{ display: "grid", gridTemplateColumns: "72px 1fr", gap: 10, padding: "5px 0", fontSize: 12.5, lineHeight: 1.4 }}>
              <span style={{ color: "var(--muted)", fontWeight: 600, ...NUM }}>{short(m.month)}</span>
              <span style={{ color: "var(--text)" }}>{m.text}</span>
            </li>
          ))}
        </ol>
      </Section>

      {/* What extra would do */}
      <Section title={`What extra a month would do for ${t.name}`}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, ...NUM }}>
          <thead><tr>
            <th style={{ ...th, textAlign: "left", paddingLeft: 0 }}>Extra / month</th>
            <th style={th}>Paid off</th><th style={th}>Sooner</th><th style={th}>Interest saved</th>
          </tr></thead>
          <tbody>
            {p.sensitivity.map(s => (
              <tr key={`${s.extra}-${s.steps ? "s" : ""}`} style={s.chosen ? { background: "color-mix(in srgb, var(--text) 5%, transparent)" } : undefined}>
                <td style={{ ...td, textAlign: "left", paddingLeft: 0, fontWeight: s.chosen ? 700 : 500 }}>
                  +{money(s.extra)}{s.steps ? " stepping up" : ""}{s.chosen && <span style={{ fontSize: 10, color: "var(--muted)" }}> · your plan</span>}
                </td>
                <td style={td}>{short(s.paid_off)}</td>
                <td style={td}>{s.months_sooner ? `${s.months_sooner} mo` : "—"}</td>
                <td style={td}>{s.interest_saved > 0 ? `${p.interest_saved_at_least ? "≥ " : ""}${money(s.interest_saved)}` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 8, lineHeight: 1.4 }}>
          Each row starts {p.starts}, keeps every minimum, and rolls in payments freed up as debts finish. A plan only — your Planner isn't changed.
        </div>
      </Section>
    </article>
  );
}
