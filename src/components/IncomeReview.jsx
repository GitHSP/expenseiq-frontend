import { useEffect, useState } from "react";
import Icon from "./Icon";
import { accountsAPI } from "../utils/api";
import { expectedNote, useExpectedPay } from "./ExpectedPay";

// One month's deposits: what counts as income, and what's left out and why.
// The user can put any of them right (backend expenses/income_review.py).

const monthName = ym => new Date(`${ym}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const num = v => parseFloat(v) || 0;
const small = { padding: "6px 12px", fontSize: 13 };

export default function IncomeReview({ fmt, hours = null, month: asked = null, onChanged = () => {} }) {
  const [month, setMonth] = useState(asked);
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);          // the deposit being marked as not income
  const [repeat, setRepeat] = useState(false);
  const [showOut, setShowOut] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => { setMonth(asked); }, [asked]);
  useEffect(() => {
    let live = true;
    setOpen(null);
    accountsAPI.incomeReview(month)
      .then(d => { if (live) { setData(d); setError(""); } })
      .catch(() => { if (live) setError("Couldn't load your income. Try again in a moment."); });
    return () => { live = false; };
  }, [month]);

  // Hours changed: ask again. (The two change apart, so count the changes.)
  const [asks, setAsks] = useState(0);
  useEffect(() => { setAsks(n => n + 1); }, [data, hours]);
  const expected = useExpectedPay(data?.month, asks);

  if (!data) {
    return <div className="card" style={{ fontSize: 13, color: error ? "#dc2626" : "var(--muted)" }}>{error || "Loading your income..."}</div>;
  }

  async function act(body) {
    setBusy(true); setMsg(""); setError("");
    try {
      const d = await accountsAPI.resolveIncome({ month: data.month, ...body });
      setData(d); setMsg(d.message); setOpen(null); setRepeat(false);
      if (body.action !== "checked") onChanged();
    } catch (e) {
      setError(e.message || "Couldn't save that.");
    }
    setBusy(false);
  }

  const at = data.months.indexOf(data.month);
  const older = at >= 0 ? data.months[at + 1] : data.months.find(m => m < data.month);
  const newer = at > 0 ? data.months[at - 1] : null;
  const go = to => { setMsg(""); setMonth(to); };
  const arrow = (to, name, label) => (
    <button className="btn-ghost" disabled={!to || busy} onClick={() => go(to)} aria-label={label}
      style={{ padding: "6px 8px", minWidth: 40, minHeight: 40, opacity: to ? 1 : 0.35 }}>
      <Icon name={name} size={16} />
    </button>
  );

  const line = (r, extra) => (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
        <span style={{ minWidth: 0, fontSize: 14, fontWeight: 600, overflowWrap: "anywhere" }}>{r.title}</span>
        <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: "nowrap" }}>{fmt(num(r.amount))}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", marginTop: 2 }}>
        <span style={{ fontSize: 12, color: "var(--muted2)", minWidth: 0 }}>
          {shortDate(r.date)} · {r.why || r.category}{r.typed_in ? " · typed in" : r.account ? ` · ${r.account}` : ""}
        </span>
        {extra}
      </div>
    </>
  );

  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div className="card-title" style={{ marginBottom: 0 }}>Check your income</div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {arrow(older, "chevron-left", "Earlier month")}
          <span style={{ fontSize: 14, fontWeight: 700, minWidth: 120, textAlign: "center" }}>{monthName(data.month)}</span>
          {arrow(newer, "chevron-right", "Later month")}
        </div>
      </div>
      <div style={{ fontSize: 24, fontWeight: 800, marginTop: 6 }}>{fmt(num(data.total))}</div>
      <div style={{ fontSize: 13, color: "var(--muted2)", marginBottom: 8 }}>
        counted as income from {data.counted.length} deposit{data.counted.length === 1 ? "" : "s"}
        {expected.items.length > 0 && <> · <strong style={{ color: "var(--text)" }}>{fmt(expected.total)}</strong> still expected</>}
      </div>
      <div aria-live="polite">
        {msg && <div style={{ fontSize: 13, color: "#059669", marginBottom: 8 }}>{msg}</div>}
        {error && <div style={{ fontSize: 13, color: "#dc2626", marginBottom: 8 }}>{error}</div>}
      </div>

      {expected.items.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 700, padding: "8px 0" }}>Expected</div>
          {expected.items.map((p, i) => (
            <div key={`${p.label}-${p.date}-${i}`} style={{ borderTop: "1px dashed var(--border)", padding: "10px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
                <span style={{ minWidth: 0, fontSize: 14, fontWeight: 600, overflowWrap: "anywhere" }}>{p.label}</span>
                <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: "nowrap", color: "var(--muted)" }}>~{fmt(num(p.amount))}</span>
              </div>
              <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 2 }}>{expectedNote(p)}</div>
            </div>
          ))}
          <div style={{ fontSize: 12, color: "var(--muted2)" }}>
            Not counted yet. Upload the month's statement and the real pay replaces it.
          </div>
        </div>
      )}

      {data.counted.length === 0 && expected.items.length === 0 && (
        <div style={{ fontSize: 13, color: "var(--muted)", padding: "8px 0" }}>No income found this month. Upload the month's statement to see it here.</div>
      )}
      {data.counted.map(r => {
        const id = `${r.typed_in ? "t" : "s"}${r.id}`;
        return (
          <div key={id} style={{ borderTop: "1px solid var(--subtle2)", padding: "10px 0" }}>
            {line(r, r.typed_in ? (
              <button className="btn-ghost" style={{ ...small, color: "#dc2626" }} disabled={busy}
                onClick={() => window.confirm(`Delete "${r.title}" (${fmt(num(r.amount))})? You typed this one in, and it can't be undone.`) && act({ action: "remove_typed", id: r.id })}>
                Delete
              </button>
            ) : (
              <button className="btn-ghost" style={small} disabled={busy} aria-expanded={open === id}
                onClick={() => { setOpen(open === id ? null : id); setRepeat(false); }}>
                {open === id ? "Cancel" : "Not income"}
              </button>
            ))}
            {open === id && (
              <div style={{ background: "var(--subtle)", borderRadius: 10, padding: 12, marginTop: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>What is it?</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {[["own", "My own money"], ["friend", "From a friend"], ["other", "Something else"]].map(([reason, label]) => (
                    <button key={reason} className="btn-secondary" style={small} disabled={busy || (repeat && reason === "other")}
                      onClick={() => act({ action: "not_income", id: r.id, reason, repeat })}>{label}</button>
                  ))}
                </div>
                {r.can_repeat && (
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginTop: 10, cursor: "pointer" }}>
                    <input type="checkbox" checked={repeat} onChange={e => setRepeat(e.target.checked)} />
                    Do this for every deposit from {r.name}
                  </label>
                )}
              </div>
            )}
          </div>
        );
      })}

      {data.counted.length > 0 && (
        <div style={{ borderTop: "1px solid var(--subtle2)", paddingTop: 12 }}>
          {data.checked ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#059669" }}>
              <Icon name="check" size={14} /> You checked this month
            </span>
          ) : (
            <button className="btn-primary" disabled={busy} onClick={() => act({ action: "checked" })}>All of this is income</button>
          )}
        </div>
      )}

      {data.left_out.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <button className="btn-ghost" style={{ padding: "6px 0", fontSize: 13 }} aria-expanded={showOut} onClick={() => setShowOut(s => !s)}>
            {showOut ? "Hide" : "Show"} money in that isn't counted ({data.left_out.length}, {fmt(num(data.left_out_total))})
          </button>
          {showOut && data.left_out.map(r => (
            <div key={r.id} style={{ borderTop: "1px solid var(--subtle2)", padding: "10px 0" }}>
              {line(r, r.by_rule ? <span style={{ fontSize: 12, color: "var(--muted)" }}>Set by your rule</span> : (
                <button className="btn-ghost" style={small} disabled={busy} onClick={() => act({ action: "income", id: r.id })}>Count as income</button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
