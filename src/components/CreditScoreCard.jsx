import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";

// Credit scores the user reads in Borrowell (Equifax) and Credit Karma
// (TransUnion), and a rough outlook as the card plan brings usage down.
// The bureaus' formulas aren't public: the outlook is a range, not a promise.

const BUREAUS = [["equifax", "Equifax · Borrowell"], ["transunion", "TransUnion · Credit Karma"]];
const eyebrow = { fontSize: 11, fontWeight: 600, color: "var(--muted2)", textTransform: "uppercase", letterSpacing: "0.5px" };
const monthName = key => new Date(`${key}-15T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });
const niceDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const scoreColor = s => s >= 760 ? "#059669" : s >= 660 ? "#65a30d" : s >= 560 ? "#d97706" : "#dc2626";

export default function CreditScoreCard({ refreshKey }) {
  const [data, setData] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ bureau: "equifax", score: "", as_of: todayIso() });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { financialPlannerAPI.getCredit().then(setData).catch(() => setData(null)); }, [refreshKey]);
  if (!data) return null;

  async function save() {
    setBusy(true); setErr("");
    try { setData(await financialPlannerAPI.addCredit({ ...form, score: Number(form.score) })); setAdding(false); setForm(f => ({ ...f, score: "" })); }
    catch (e) { setErr(e.message || "Couldn't save."); }
    finally { setBusy(false); }
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <div style={eyebrow}>Credit score</div>
        <button className="btn-secondary" style={{ padding: "6px 12px", fontSize: 13 }} onClick={() => { setAdding(a => !a); setErr(""); }}>
          {adding ? "Cancel" : data.bureaus.length ? "Update" : "Add your score"}
        </button>
      </div>

      {adding && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8, marginTop: 10 }}>
          <div>
            <label className="label" htmlFor="cs-bureau">From</label>
            <select id="cs-bureau" className="input" value={form.bureau} onChange={e => setForm({ ...form, bureau: e.target.value })}>
              {BUREAUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="cs-score">Score</label>
            <input id="cs-score" className="input" type="number" min="300" max="900" inputMode="numeric" value={form.score}
              onChange={e => setForm({ ...form, score: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="cs-date">As of</label>
            <input id="cs-date" className="input" type="date" value={form.as_of} onChange={e => setForm({ ...form, as_of: e.target.value })} />
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button className="btn-primary" style={{ padding: "10px 16px", width: "100%" }} disabled={busy || !form.score} onClick={save}>
              {busy ? "Saving..." : "Save"}
            </button>
          </div>
          {err && <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#dc2626" }}>{err}</div>}
        </div>
      )}

      {!data.bureaus.length && !adding && (
        <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 6 }}>
          Add your score from Borrowell (Equifax) and Credit Karma (TransUnion) to see where your card plan takes it.
        </div>
      )}

      {data.bureaus.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, marginTop: 10 }}>
          {data.bureaus.map(b => (
            <div key={b.bureau} style={{ padding: "10px 12px", borderRadius: 10, background: "var(--subtle)", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: 12, color: "var(--muted2)", fontWeight: 600 }}>{BUREAUS.find(([k]) => k === b.bureau)[1]}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontSize: 28, fontWeight: 800, color: scoreColor(b.score) }}>{b.score}</span>
                {b.change !== null && b.change !== 0 && (
                  <span style={{ fontSize: 13, fontWeight: 700, color: b.change > 0 ? "#059669" : "#dc2626" }}>
                    {b.change > 0 ? "▲" : "▼"} {Math.abs(b.change)}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 11, color: "var(--muted2)" }}>as of {niceDate(b.as_of)}</div>
            </div>
          ))}
        </div>
      )}

      {data.usage_percent !== null && data.bureaus.length > 0 && (
        <div style={{ fontSize: 13, marginTop: 12 }}>
          Card usage is <b>{Math.round(data.usage_percent)}%</b>, the biggest thing you can change.
          {data.cards_over_90.length > 0 && <> Over 90%: {data.cards_over_90.join(", ")}.</>}
        </div>
      )}

      {data.bureaus.length > 0 && (data.has_plan ? (
        <div style={{ marginTop: 10 }}>
          <div style={eyebrow}>With your card plan</div>
          {data.bureaus[0].outlook.length === 0 ? (
            <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 4 }}>Your plan doesn't take usage under the next level yet.</div>
          ) : data.bureaus[0].outlook.map((o, i) => (
            <div key={o.month} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 0", borderTop: "1px solid var(--subtle2)" }}>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>Under {o.under}% in {monthName(o.month)}</span>
                <span style={{ display: "block", fontSize: 12, color: "var(--muted2)" }}>Shows in your score around {monthName(o.shows_in)}</span>
              </span>
              <span style={{ textAlign: "right", fontSize: 13, whiteSpace: "nowrap" }}>
                {data.bureaus.map(b => b.outlook[i] && (
                  <span key={b.bureau} style={{ display: "block" }}>
                    <span style={{ color: "var(--muted2)" }}>{b.bureau === "equifax" ? "EQ" : "TU"} </span>
                    <b>{b.outlook[i].score_low}–{b.outlook[i].score_high}</b>
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ fontSize: 13, color: "var(--muted2)", marginTop: 8 }}>
          Set a card usage plan (Analytics → Card usage) to see where it takes your score.
        </div>
      ))}

      {data.bureaus.length > 0 && (
        <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 8 }}>
          A rough estimate from card usage only: the bureaus' formulas aren't public. Paying on time every month keeps it on track;
          new credit applications pull it down for a while. Update your scores when the apps refresh to compare.
        </div>
      )}
    </div>
  );
}
