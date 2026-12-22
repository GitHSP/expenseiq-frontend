import { useId, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// A chart under one of Aurora's replies. The server builds it from the app's own
// figures (backend assistant/charts.py):
//   {type: bar|hbar|line, title, x, series, data, unit, note, headline: {label, value|text, sub}}
// Two series at most, in a fixed order: blue, then green (checked for colour-blind
// separation in light and dark). A "target" series is a grey dashed reference line.

const COLORS = { light: ["#0070f3", "#059669"], dark: ["#3b8eff", "#10b981"] };
const TARGET = { light: "#9ca3af", dark: "#6b7280" };
const NUM = { fontVariantNumeric: "tabular-nums" };

function compact(v) {
  const n = Number(v) || 0, abs = Math.abs(n);
  const s = abs >= 10000 ? `${Math.round(abs / 1000)}k` : abs >= 1000 ? `${(abs / 1000).toFixed(1).replace(/\.0$/, "")}k` : abs.toFixed(0);
  return `${n < 0 ? "-" : ""}$${s}`;
}

function exact(v, pct) {
  if (v === null || v === undefined) return "—";
  if (pct) return `${Number(v).toFixed(1).replace(/\.0$/, "")}%`;
  const n = Number(v);
  return `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function ChartTooltip({ active, payload, label, pct, colorOf }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, padding: "8px 10px",
                  boxShadow: "0 8px 24px var(--shadow)", fontSize: 12, minWidth: 130 }}>
      <div style={{ fontWeight: 600, color: "var(--muted)", marginBottom: 4 }}>{label}</div>
      {payload.map(p => (
        <div key={p.dataKey} style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "space-between", lineHeight: 1.7 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--text)" }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: colorOf(p.dataKey) }} />{p.name}
          </span>
          <span style={{ fontWeight: 700, color: "var(--text)", ...NUM }}>{exact(p.value, pct)}</span>
        </div>
      ))}
    </div>
  );
}

export default function AuroraChart({ chart, bare = false }) {
  const [table, setTable] = useState(false);
  const gid = useId().replace(/:/g, "");
  if (!chart?.data?.length) return null;

  const dark = typeof document !== "undefined" && document.body.classList.contains("dark");
  const palette = COLORS[dark ? "dark" : "light"];
  const grey = TARGET[dark ? "dark" : "light"];
  const pct = chart.unit === "%";
  const series = chart.series || [];
  const colors = {};
  series.forEach((s, i) => { colors[s.key] = s.key === "target" ? grey : palette[Math.min(i, palette.length - 1)]; });
  const colorOf = k => colors[k] || palette[0];
  const tick = v => (pct ? `${v}%` : compact(v));
  const axis = { fontSize: 11, fill: "var(--muted)" };
  const grid = <CartesianGrid stroke="var(--border)" strokeOpacity={0.6} vertical={false} />;
  const tooltip = (cursor) => (
    <Tooltip content={<ChartTooltip pct={pct} colorOf={colorOf} />} cursor={cursor} wrapperStyle={{ outline: "none" }} />
  );
  const h = chart.headline;
  const hbar = chart.type === "hbar";
  const height = hbar ? Math.max(120, chart.data.length * 34 + 16) : 190;

  let body;
  if (chart.type === "line") {
    const main = series.find(s => s.key !== "target");
    body = (
      <AreaChart data={chart.data} margin={{ top: 6, right: 8, left: -6, bottom: 0 }}>
        <defs>
          <linearGradient id={`fill-${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={colorOf(main?.key)} stopOpacity={0.22} />
            <stop offset="100%" stopColor={colorOf(main?.key)} stopOpacity={0} />
          </linearGradient>
        </defs>
        {grid}
        <XAxis dataKey={chart.x} tick={axis} tickLine={false} axisLine={false} minTickGap={24} tickMargin={6} />
        <YAxis tick={axis} tickFormatter={tick} tickLine={false} axisLine={false} width={50} tickCount={4} />
        {tooltip({ stroke: "var(--muted)", strokeWidth: 1, strokeDasharray: "3 3" })}
        {series.map(s => s.key === "target" ? (
          <Line key={s.key} type="stepAfter" dataKey={s.key} name={s.name} stroke={colorOf(s.key)} strokeWidth={1.5}
            strokeDasharray="5 4" dot={false} activeDot={false} isAnimationActive={false} />
        ) : (
          <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={colorOf(s.key)} strokeWidth={2}
            fill={s.key === main?.key ? `url(#fill-${gid})` : "none"} dot={false} connectNulls
            activeDot={{ r: 4.5, strokeWidth: 2, stroke: "var(--card)", fill: colorOf(s.key) }} isAnimationActive={false} />
        ))}
      </AreaChart>
    );
  } else if (hbar) {
    const key = series[0]?.key;
    body = (
      <BarChart data={chart.data} layout="vertical" margin={{ top: 0, right: 64, left: 0, bottom: 0 }} barCategoryGap={8}>
        <XAxis type="number" hide domain={[0, "dataMax"]} />
        <YAxis type="category" dataKey={chart.x} tick={{ ...axis, fill: "var(--text)" }} tickLine={false} axisLine={false} width={116} />
        {tooltip({ fill: "var(--border)", opacity: 0.35 })}
        <Bar dataKey={key} name={series[0]?.name} radius={[0, 4, 4, 0]} maxBarSize={16} isAnimationActive={false}
          background={{ fill: "var(--border)", opacity: 0.35, radius: 4 }}>
          {chart.data.map((_, i) => <Cell key={i} fill={colorOf(key)} />)}
          <LabelList dataKey={key} position="right" offset={8} formatter={v => (pct ? `${v}%` : compact(v))}
            style={{ fontSize: 11, fontWeight: 600, fill: "var(--text)", ...NUM }} />
        </Bar>
      </BarChart>
    );
  } else {
    body = (
      <BarChart data={chart.data} margin={{ top: 6, right: 8, left: -6, bottom: 0 }} barGap={2} barCategoryGap="28%">
        {grid}
        <XAxis dataKey={chart.x} tick={axis} tickLine={false} axisLine={false} tickMargin={6} />
        <YAxis tick={axis} tickFormatter={tick} tickLine={false} axisLine={false} width={50} tickCount={4}
          domain={chart.ref ? [0, dataMax => Math.max(dataMax, chart.ref.value) * 1.05] : undefined} />
        {tooltip({ fill: "var(--border)", opacity: 0.35 })}
        {/* A line to stay under, e.g. 90% of a card's limit */}
        {chart.ref && (
          <ReferenceLine y={chart.ref.value} stroke="var(--muted)" strokeDasharray="5 4" strokeWidth={1.5} ifOverflow="extendDomain"
            label={{ value: chart.ref.label, position: "insideTopRight", fill: "var(--muted)", fontSize: 11 }} />
        )}
        {series.map(s => (
          <Bar key={s.key} dataKey={s.key} name={s.name} fill={colorOf(s.key)} radius={[4, 4, 0, 0]} maxBarSize={22}
            isAnimationActive={false} />
        ))}
      </BarChart>
    );
  }

  const pill = active => ({
    fontSize: 11, fontWeight: 600, padding: "3px 9px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit",
    border: "1px solid var(--border)", background: active ? "var(--text)" : "transparent",
    color: active ? "var(--card)" : "var(--muted)",
  });

  return (
    <figure className="aurora-chart" aria-label={chart.title}
      style={bare ? { margin: 0, minWidth: 0 } : { margin: "12px 0 4px", padding: 14, border: "1px solid var(--border)", borderRadius: 14,
               background: "var(--card)", boxShadow: "0 1px 3px var(--shadow)", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
        <figcaption style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)", letterSpacing: 0.2 }}>{chart.title}</figcaption>
        <button type="button" onClick={() => setTable(t => !t)} style={pill(table)} aria-pressed={table}>
          {table ? "Chart" : "Table"}
        </button>
      </div>

      {h && (
        <div style={{ margin: "6px 0 10px" }}>
          <div style={{ fontSize: 11, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 0.6, fontWeight: 600 }}>{h.label}</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 24, fontWeight: 700, color: "var(--text)", letterSpacing: -0.5, ...NUM }}>
              {h.text ?? exact(h.value, pct)}
            </span>
            {h.sub && <span style={{ fontSize: 12, color: "var(--muted)", ...NUM }}>{h.sub}</span>}
          </div>
        </div>
      )}

      {series.length > 1 && !table && (
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", margin: "0 0 8px" }}>
          {series.map(s => (
            <span key={s.key} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--muted)", fontWeight: 600 }}>
              {s.key === "target"
                ? <span style={{ width: 14, borderTop: `2px dashed ${colorOf(s.key)}` }} />
                : <span style={{ width: 8, height: 8, borderRadius: 2, background: colorOf(s.key) }} />}
              {s.name}
            </span>
          ))}
        </div>
      )}

      {table ? (
        <div style={{ maxHeight: 260, overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, ...NUM }}>
            <thead><tr>
              <th style={{ textAlign: "left", padding: "6px 8px 6px 0", color: "var(--muted)", fontWeight: 600, borderBottom: "1px solid var(--border)" }}></th>
              {series.map(s => <th key={s.key} style={{ textAlign: "right", padding: "6px 0 6px 12px", color: "var(--muted)", fontWeight: 600, borderBottom: "1px solid var(--border)" }}>{s.name}</th>)}
            </tr></thead>
            <tbody>
              {chart.data.map((r, i) => (
                <tr key={i}>
                  <td style={{ padding: "5px 8px 5px 0", color: "var(--text)", borderBottom: "1px solid var(--border)" }}>{r[chart.x]}</td>
                  {series.map(s => <td key={s.key} style={{ textAlign: "right", padding: "5px 0 5px 12px", color: "var(--text)", borderBottom: "1px solid var(--border)" }}>{exact(r[s.key], pct)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ width: "100%", height }}>
          <ResponsiveContainer width="100%" height="100%">{body}</ResponsiveContainer>
        </div>
      )}

      {chart.note && <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 8, lineHeight: 1.4 }}>{chart.note}</div>}
    </figure>
  );
}
