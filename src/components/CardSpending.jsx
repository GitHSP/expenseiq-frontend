import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CATEGORIES } from "../constants/categories";
import { CategoryIcon } from "./Icon";
import { accountsAPI } from "../utils/api";

// What was bought on the credit cards, from the card statements. These aren't
// in Expenses: spending counts each payment to a card from the bank instead.

const num = v => parseFloat(v) || 0;
const monthShort = ym => new Date(`${ym}-15T12:00:00`).toLocaleDateString("en-US", { month: "short" });
const monthLong = ym => new Date(`${ym}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
const RANGES = [[3, "3 months"], [6, "6 months"], [12, "12 months"]];

const TOOLTIP_STYLE = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8,
  color: "var(--text)", fontSize: 12 };

function Stat({ label, value, note }) {
  return (
    <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--muted2)" }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800 }}>{value}</div>
      {note && <div style={{ fontSize: 12, color: "var(--muted2)" }}>{note}</div>}
    </div>
  );
}

function Row({ left, right, sub, bar }) {
  return (
    <div style={{ padding: "9px 0", borderTop: "1px solid var(--subtle2)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <span style={{ minWidth: 0, display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600 }}>{left}</span>
        <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: "nowrap" }}>{right}</span>
      </div>
      {sub && <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 2 }}>{sub}</div>}
      {bar !== undefined && (
        <div style={{ height: 6, borderRadius: 4, background: "var(--subtle2)", marginTop: 6 }}>
          <div style={{ width: `${Math.max(2, bar * 100)}%`, height: "100%", borderRadius: 4, background: "var(--accent)" }} />
        </div>
      )}
    </div>
  );
}

export default function CardSpending({ fmt }) {
  const [months, setMonths] = useState(6);
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    accountsAPI.cards(months).then(d => { if (live) { setData(d); setErr(""); } })
      .catch(() => { if (live) setErr("Couldn't load your card statements."); });
    return () => { live = false; };
  }, [months]);

  if (err && !data) return <div className="card" style={{ fontSize: 13, color: "#dc2626" }}>{err}</div>;
  if (!data) return <div className="card" style={{ fontSize: 13, color: "var(--muted2)" }}>Loading your card statements...</div>;

  const t = data.total;
  const chart = data.months.map(m => ({ ym: m.month, name: monthShort(m.month), purchases: num(m.purchases),
                                        charges: num(m.charges), paid: num(m.paid) }));
  const topCat = Math.max(1, ...data.categories.map(c => num(c.total)));
  const catOf = name => CATEGORIES.find(c => c.name === name) || CATEGORIES.find(c => c.name === "Other");

  return (
    <>
      <div className="card" style={{ marginBottom: 16, fontSize: 13, color: "var(--muted2)" }}>
        Card purchases aren't in your expenses. Spending counts each payment to a card from the bank
        ("Credit card payment"), so nothing is counted twice. Here is what was bought on the cards.
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {RANGES.map(([n, label]) => (
          <button key={n} onClick={() => setMonths(n)} className={months === n ? "btn-primary" : "btn-secondary"}
            style={{ padding: "6px 12px", fontSize: 13 }}>{label}</button>
        ))}
      </div>

      {!data.cards.length ? (
        <div className="card" style={{ fontSize: 13, color: "var(--muted2)" }}>
          No card statements in this period. Upload a credit card statement under Accounts.
        </div>
      ) : <>
        <div className="card" style={{ marginBottom: 16, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
          <Stat label="Bought on cards" value={fmt(t.purchases)} note={num(t.refunds) ? `${fmt(t.refunds)} refunded` : null} />
          <Stat label="Interest & fees" value={fmt(t.charges)} />
          <Stat label="Paid from the bank" value={fmt(t.paid)} note="Counted in your spending" />
        </div>

        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>Bought on cards, by month</div>
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--subtle2)" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--muted)" }} />
                <YAxis width={56} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--muted)" }}
                  tickFormatter={v => fmt(v).replace(/\.\d+$/, "")} />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "var(--subtle)" }}
                  labelFormatter={(_, p) => (p?.[0] ? monthLong(p[0].payload.ym) : "")}
                  formatter={(v, _, p) => [`${fmt(v)} · interest & fees ${fmt(p.payload.charges)} · paid ${fmt(p.payload.paid)}`, "Bought"]} />
                <Bar dataKey="purchases" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
          <div className="card">
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>By card</div>
            {data.cards.map(c => (
              <Row key={c.id} left={c.name} right={fmt(c.purchases)}
                sub={`${c.count} purchase${c.count === 1 ? "" : "s"} · interest & fees ${fmt(c.charges)} · paid ${fmt(c.paid)}` +
                     (c.balance !== null ? ` · balance ${fmt(c.balance)}` : "")} />
            ))}
          </div>

          <div className="card">
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>By category</div>
            {data.categories.map(c => (
              <Row key={c.name} left={<><CategoryIcon cat={catOf(c.name)} size={22} /> {c.name}</>}
                right={fmt(c.total)} bar={num(c.total) / topCat} />
            ))}
          </div>

          <div className="card">
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Top merchants</div>
            {data.merchants.map(m => (
              <Row key={m.name} left={<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</span>}
                right={fmt(m.total)} sub={`${m.count}× · ${m.category}`} />
            ))}
          </div>
        </div>
      </>}
    </>
  );
}
