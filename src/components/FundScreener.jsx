import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";
import Icon from "./Icon";

// Invest page: the funds and stocks you're looking at, side by side, with what their
// own weekly prices show (returns, swings, worst drop) and a risk level measured from
// the swings. You add them; the app never picks. Past data, not advice.
const RISK = {
  low:    { label: "Low",    color: "#059669", bg: "rgba(5,150,105,0.12)" },
  medium: { label: "Medium", color: "#d97706", bg: "rgba(217,119,6,0.12)" },
  high:   { label: "High",   color: "#dc2626", bg: "rgba(220,38,38,0.12)" },
};
const COLS = [
  ["return_1y", "1 yr"], ["return_3y", "3 yr / yr"], ["return_5y", "5 yr / yr"],
  ["swings", "Swings / yr"], ["worst_drop", "Worst drop"], ["fee", "Fee"],
];
const pct = v => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${Number(v).toFixed(1)}%`);
const th = { padding: "8px 10px", fontSize: 11, fontWeight: 700, color: "var(--muted2)", textTransform: "uppercase",
             letterSpacing: "0.4px", whiteSpace: "nowrap", textAlign: "right", cursor: "pointer", userSelect: "none" };
const td = { padding: "9px 10px", fontSize: 13, textAlign: "right", whiteSpace: "nowrap", borderTop: "1px solid var(--subtle2)" };
const field = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 10px",
                fontSize: 13, color: "var(--text)", fontFamily: "inherit" };

export default function FundScreener({ showToast = () => {} }) {
  const [data, setData] = useState(null);
  const [risk, setRisk] = useState("all");
  const [sort, setSort] = useState({ key: "return_5y", dir: -1 });
  const [symbol, setSymbol] = useState("");
  const [fee, setFee] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { financialPlannerAPI.getFunds().then(setData).catch(() => {}); }, []);
  if (!data) return null;

  async function add(e) {
    e.preventDefault();
    if (!symbol.trim()) return;
    setBusy(true);
    try {
      setData(await financialPlannerAPI.addFund({ symbol: symbol.trim(), fee: fee.trim() }));
      showToast(`Added ${symbol.trim().toUpperCase()}. Prices arrive with the next daily fetch.`);
      setSymbol(""); setFee("");
    } catch (err) { showToast(err.message || "Couldn't add it", "error"); }
    finally { setBusy(false); }
  }
  async function remove(f) {
    if (!window.confirm(`Take ${f.symbol} off your list?`)) return;
    try { setData(await financialPlannerAPI.deleteFund(f.id)); } catch (err) { showToast(err.message || "Couldn't remove it", "error"); }
  }
  async function editFee(f) {
    const v = window.prompt(`${f.symbol}: yearly fee (MER) in %, from its fact sheet`, f.fee ?? "");
    if (v === null) return;
    try { setData(await financialPlannerAPI.updateFund(f.id, { fee: v.trim() })); } catch (err) { showToast(err.message || "Couldn't save it", "error"); }
  }

  const value = (f, key) => key === "fee" ? (f.fee === null ? null : Number(f.fee)) : f.figures?.[key] ?? null;
  const rows = data.funds
    .filter(f => risk === "all" || f.figures?.risk === risk)
    .sort((a, b) => {
      const x = value(a, sort.key), y = value(b, sort.key);
      if (x === null) return 1;
      if (y === null) return -1;
      return (x - y) * sort.dir;
    });
  const counts = Object.fromEntries(Object.keys(RISK).map(k => [k, data.funds.filter(f => f.figures?.risk === k).length]));

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="card-title" style={{ marginBottom: 2 }}>Fund screener</div>
      <div style={{ fontSize: 12, color: "var(--muted2)", marginBottom: 12 }}>
        Funds and stocks you're looking at, compared on their own past prices. Risk is measured from how much each one swings:
        Low under {data.levels.low}% a year, Medium {data.levels.low}–{data.levels.high}%, High over {data.levels.high}%.
      </div>

      <form onSubmit={add} style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
        <input style={{ ...field, flex: "1 1 160px" }} value={symbol} onChange={e => setSymbol(e.target.value)}
          placeholder="Symbol, e.g. XEQT.TRT or VTI" aria-label="Symbol" />
        <input style={{ ...field, flex: "0 1 130px" }} value={fee} onChange={e => setFee(e.target.value)} inputMode="decimal"
          placeholder="Fee % (optional)" aria-label="Yearly fee in percent" />
        <button className="btn-primary" type="submit" disabled={busy || !symbol.trim()} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <Icon name="plus" size={14} /> Add
        </button>
      </form>
      <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: -6, marginBottom: 12 }}>
        Toronto listings end in .TRT, Canadian venture ones in .TRV; US ones have no ending.
      </div>

      {data.funds.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
          {[["all", `All ${data.funds.length}`], ...Object.entries(RISK).map(([k, r]) => [k, `${r.label} ${counts[k]}`])].map(([k, label]) => (
            <button key={k} onClick={() => setRisk(k)} style={{
              border: "1px solid var(--border)", borderRadius: 20, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer",
              fontFamily: "inherit", background: risk === k ? "var(--accent)" : "transparent", color: risk === k ? "var(--accent-ink)" : "var(--text)",
            }}>{label}</button>
          ))}
        </div>
      )}

      {data.funds.length === 0 ? (
        <div style={{ fontSize: 13, color: "var(--muted2)" }}>Add a fund or stock you're considering to see how it has done.</div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 760 }}>
            <thead>
              <tr>
                <th style={{ ...th, textAlign: "left", cursor: "default" }}>Fund</th>
                <th style={{ ...th, cursor: "default" }}>Price</th>
                {COLS.map(([key, label]) => (
                  <th key={key} style={th} onClick={() => setSort(s => ({ key, dir: s.key === key ? -s.dir : -1 }))}>
                    {label}{sort.key === key ? (sort.dir < 0 ? " ▼" : " ▲") : ""}
                  </th>
                ))}
                <th style={{ ...th, cursor: "default" }}>Risk</th>
                <th style={{ ...th, cursor: "default" }} />
              </tr>
            </thead>
            <tbody>
              {rows.map(f => {
                const g = f.figures, r = g && RISK[g.risk];
                return (
                  <tr key={f.id}>
                    <td style={{ ...td, textAlign: "left", whiteSpace: "normal", minWidth: 160 }}>
                      <div style={{ fontWeight: 700 }}>{f.symbol}</div>
                      <div style={{ fontSize: 11, color: "var(--muted2)" }}>
                        {f.name || (f.error ? f.error : f.fetched_at ? "" : "Prices arrive with the next daily fetch")}
                        {g && !f.adjusted ? " · price only, dividends not included" : ""}
                        {g && g.years_measured < 5 ? ` · ${g.years_measured} yrs of data` : ""}
                      </div>
                    </td>
                    <td style={td}>{g ? `${g.price.toFixed(2)} ${f.currency}` : "—"}</td>
                    <td style={td}>{pct(g?.return_1y)}</td>
                    <td style={td}>{pct(g?.return_3y)}</td>
                    <td style={td}>{pct(g?.return_5y)}</td>
                    <td style={td}>{g ? `${g.swings.toFixed(1)}%` : "—"}</td>
                    <td style={{ ...td, color: g && g.worst_drop < -20 ? "#dc2626" : undefined }}
                        title={g?.worst_drop_date ? `Lowest point: ${g.worst_drop_date}` : undefined}>{g ? `${g.worst_drop.toFixed(1)}%` : "—"}</td>
                    <td style={td}>
                      <button onClick={() => editFee(f)} style={{ background: "none", border: "none", color: "var(--accent-text)", cursor: "pointer", fontFamily: "inherit", fontSize: 13, padding: 0 }}>
                        {f.fee !== null ? `${Number(f.fee).toFixed(2)}%` : "Add"}
                      </button>
                    </td>
                    <td style={td}>{r ? <span style={{ background: r.bg, color: r.color, fontWeight: 700, fontSize: 12, padding: "3px 9px", borderRadius: 12 }}>{r.label}</span> : "—"}</td>
                    <td style={td}>
                      <button className="btn-ghost" aria-label={`Remove ${f.symbol}`} onClick={() => remove(f)} style={{ padding: 4 }}>
                        <Icon name="trash" size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 10, lineHeight: 1.5 }}>
        {data.note} Returns over 3 and 5 years are per year. Prices are weekly closes from Alpha Vantage, refreshed once a week.
      </div>
    </div>
  );
}
