import Icon from "./Icon";

// An investment account's holdings: what it holds and each one's target %, with
// each fund's figures from the weekly prices the fund price job fetches (the same
// as the fund screener's): price, 1-year return, payout yield, risk. Past data only.

const RISK = {
  low:    { label: "Low",    color: "#059669", bg: "rgba(5,150,105,0.12)" },
  medium: { label: "Medium", color: "#d97706", bg: "rgba(217,119,6,0.12)" },
  high:   { label: "High",   color: "#dc2626", bg: "rgba(220,38,38,0.12)" },
};
const pct = v => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${v}%`);
const cell = { padding: "7px 8px", borderBottom: "1px solid var(--border)", fontSize: 12, whiteSpace: "nowrap" };
const box = {
  background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8,
  padding: "8px 10px", fontSize: 13, color: "var(--text)", fontFamily: "inherit", minWidth: 0,
};

export function HoldingsEditor({ value, onChange }) {
  const rows = value || [];
  const set = (i, k, v) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const total = rows.reduce((t, r) => t + (parseFloat(r.target) || 0), 0);
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)", marginBottom: 6 }}>
        Holdings and target %
        <span style={{ fontWeight: 400 }}> · Toronto-listed: add .TRT (CASH.TRT, XBB.TRT); US ones as they are (VTI)</span>
      </div>
      {rows.map((r, i) => (
        <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6 }}>
          <input style={{ ...box, flex: 2, textTransform: "uppercase" }} placeholder="Symbol, e.g. XBB.TRT"
            value={r.symbol} onChange={e => set(i, "symbol", e.target.value)} aria-label="Symbol" />
          <input style={{ ...box, flex: 1 }} type="number" inputMode="decimal" step="any" placeholder="%"
            value={r.target} onChange={e => set(i, "target", e.target.value)} aria-label="Target %" />
          <button className="btn-ghost" style={{ padding: "0 8px" }} aria-label="Remove"
            onClick={() => onChange(rows.filter((_, j) => j !== i))}><Icon name="x" size={14} /></button>
        </div>
      ))}
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button className="btn-secondary" style={{ padding: "6px 12px", fontSize: 12 }}
          onClick={() => onChange([...rows, { symbol: "", target: "" }])}>+ Add a holding</button>
        {rows.length > 0 && (
          <span style={{ fontSize: 12, color: Math.abs(total - 100) < 0.6 ? "var(--muted)" : "#d97706" }}>
            Total {Math.round(total * 10) / 10}%{Math.abs(total - 100) >= 0.6 ? " (should be 100%)" : ""}
          </span>
        )}
      </div>
    </div>
  );
}

export function HoldingsTable({ h, m }) {
  if (!h?.rows?.length) return null;
  const a = h.average || {};
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Holdings</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ color: "var(--muted)", textAlign: "left" }}>
              {["Fund", "Target", "≈ In it", "Price", "1 yr", "Yield", "Risk"].map(t => (
                <th key={t} style={{ ...cell, fontWeight: 600, textAlign: t === "Fund" ? "left" : "right" }}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {h.rows.map(r => {
              const g = r.figures, risk = g && RISK[g.risk];
              const y = g && (g.yield_recent ?? g.yield_12m);
              return (
                <tr key={r.symbol}>
                  <td style={{ ...cell, whiteSpace: "normal", minWidth: 140 }}>
                    <div style={{ fontWeight: 600 }}>{r.symbol}</div>
                    <div style={{ color: "var(--muted)", fontSize: 11 }}>
                      {r.name || (r.error ? r.error : r.fetched_at ? "" : "Prices come with the next fund price run")}
                    </div>
                  </td>
                  <td style={{ ...cell, textAlign: "right" }}>{r.target}%</td>
                  <td style={{ ...cell, textAlign: "right" }}>{r.amount !== null ? m(r.amount) : "—"}</td>
                  <td style={{ ...cell, textAlign: "right" }}>{g ? `$${Number(g.price).toFixed(2)}` : "—"}</td>
                  <td style={{ ...cell, textAlign: "right", color: g?.return_1y < 0 ? "#e11d48" : undefined }}>{pct(g?.return_1y)}</td>
                  <td style={{ ...cell, textAlign: "right" }}
                    title={g?.yield_recent !== null && g?.yield_recent !== undefined ? "Latest monthly payout × 12, as % of the price" : "Paid out over the last year, as % of the price"}>
                    {y !== null && y !== undefined ? `${y}%` : "—"}
                  </td>
                  <td style={{ ...cell, textAlign: "right" }}>
                    {risk ? <span style={{ background: risk.bg, color: risk.color, borderRadius: 999, padding: "2px 8px", fontWeight: 600 }}>{risk.label}</span> : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 6, lineHeight: 1.5 }}>
        {(a.return_1y !== null && a.return_1y !== undefined) && <>By your targets: 1 yr {pct(a.return_1y)}{a.yield !== null && a.yield !== undefined ? `, yield ${a.yield}%` : ""}. </>}
        "≈ In it" is the balance × each target; the actual split drifts between rebalances.
        Yield is the payout rate (a savings ETF's is close to its current interest rate). Past prices only, not advice.
      </div>
    </div>
  );
}
