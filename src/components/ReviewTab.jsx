import { useEffect, useState } from "react";
import Icon from "./Icon";
import StatementsOnly from "./StatementsOnly";
import { accountsAPI, categoriesAPI } from "../utils/api";

// Accounts → Review: everything from the statements that needs a look, across all
// months at once (backend expenses/review.py):
//   duplicates   entered twice: typed in and also on a statement (the statement's copy stays)
//   not counted  rows marked "Already recorded" whose entry was deleted later
//   to sort      merchants left as "Other", and money out of the bank that wasn't saved,
//                grouped by merchant so one answer covers every month (and future statements)
const n = v => parseFloat(v) || 0;
const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const span = (a, b) => a === b ? day(a) : `${day(a)} – ${day(b)}`;
const btn = { padding: "5px 12px", fontSize: 12 };

function Section({ icon, title, sub, count, children }) {
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="card-title" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
        <Icon name={icon} size={16} /> {title}
        <span style={{ fontSize: 11, fontWeight: 700, background: "var(--subtle)", color: "var(--muted)", borderRadius: 10, padding: "1px 8px" }}>{count}</span>
      </div>
      <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 10, lineHeight: 1.5 }}>{sub}</div>
      {children}
    </div>
  );
}

function CategoryPick({ categories, onPick, busy, label = "Set category", initial = "" }) {
  const [value, setValue] = useState(initial || "");
  useEffect(() => { setValue(initial || ""); }, [initial]);
  return (
    <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
      <select value={value} onChange={e => setValue(e.target.value)} disabled={busy} aria-label="Category"
        style={{ background: "var(--card)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 7, padding: "5px 8px", fontSize: 12, fontFamily: "inherit" }}>
        <option value="">Category…</option>
        {categories.map(c => <option key={c} value={c}>{c}</option>)}
      </select>
      <button className="btn-primary" style={btn} disabled={!value || busy} onClick={() => onPick(value)}>{label}</button>
    </span>
  );
}

// The transactions behind a group. pick(row) = controls to answer for that one only.
export function Rows({ rows = [], fmt, pick }) {
  const [open, setOpen] = useState(false);
  if (!rows.length) return null;
  return (
    <div style={{ width: "100%" }}>
      <button className="btn-ghost" aria-expanded={open} onClick={() => setOpen(o => !o)}
        style={{ padding: "6px 0", fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4 }}>
        {open ? "Hide" : "See"} {rows.length === 1 ? "the transaction" : `the ${rows.length} transactions`} <Icon name={open ? "chevron-up" : "chevron-down"} size={12} />
      </button>
      {open && (
        <div style={{ background: "var(--subtle)", borderRadius: 10, padding: "2px 12px", maxHeight: 420, overflowY: "auto" }}>
          {rows.map((r, i) => (
            <div key={r.id} style={{ borderTop: i ? "1px solid var(--border2)" : "none", padding: "8px 0", fontSize: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <span>{day(r.date)}{r.account && <span style={{ color: "var(--muted)" }}> · {r.account}</span>}</span>
                <b style={{ whiteSpace: "nowrap" }}>{fmt(r.amount)}</b>
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)", overflowWrap: "anywhere" }}>{r.text}</div>
              {pick && rows.length > 1 && <div style={{ marginTop: 6 }}>{pick(r)}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Spending and income are checked in the same place.
export default function ReviewTab({ income, ...props }) {
  const [side, setSide] = useState("spending");
  return (
    <>
      <div role="group" aria-label="What to review" style={{ display: "flex", gap: 6, marginBottom: 14 }}>
        {[["spending", "Spending"], ["income", "Income"]].map(([id, label]) => (
          <button key={id} className={side === id ? "btn-primary" : "btn-secondary"} aria-pressed={side === id}
            style={{ padding: "7px 14px", fontSize: 13 }} onClick={() => setSide(id)}>{label}</button>
        ))}
      </div>
      {side === "income" ? income : <SpendingReview {...props} />}
    </>
  );
}

function SpendingReview({ fmt, onChanged }) {
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    accountsAPI.review().then(setData).catch(() => setError("Couldn't load the review."));
    categoriesAPI.list().then(d => setCategories(d.categories.filter(c => !c.hidden && c.name !== "Other").map(c => c.name))).catch(() => {});
  }, []);

  const act = async (id, body) => {
    setBusy(id); setMsg(""); setError("");
    try {
      const r = await accountsAPI.resolveReview(body);
      setData(r); setMsg(r.message); onChanged?.();
    } catch (e) { setError(e.message || "Couldn't do that."); }
    setBusy("");
  };

  const removeAll = async () => {
    const sure = data.duplicates.filter(d => d.sure);
    if (!window.confirm(`Delete ${sure.length} typed-in copies? The statement's copy of each stays.`)) return;
    for (const kind of ["expense", "income"]) {
      const ids = sure.filter(d => d.kind === kind).flatMap(d => d.remove);
      if (ids.length) await act("all", { action: kind === "expense" ? "remove_expenses" : "remove_income", ids });
    }
  };

  if (error && !data) return <div style={{ color: "var(--neg-text)", fontSize: 13 }}>{error}</div>;
  if (!data) return <div style={{ color: "var(--muted)", fontSize: 13 }}>Checking every month…</div>;

  const sorts = data.to_review;
  const recheck = data.recheck || [];
  const acceptable = sorts.filter(g => g.kind === "uncategorized" && g.suggested);
  const unknown = sorts.filter(g => !g.suggested).length;
  const acceptAll = () => act("accept-all", { action: "accept_all",
    items: acceptable.map(g => ({ merchant: g.merchant, ids: g.ids, category: g.suggested })) });
  const shown = showAll ? sorts : sorts.slice(0, 12);
  const sureDups = data.duplicates.filter(d => d.sure);
  const clear = !data.duplicates.length && !data.not_counted.length && !sorts.length && !recheck.length;

  return (
    <div>
      {(msg || error) && (
        <div style={{ fontSize: 13, marginBottom: 12, color: error ? "var(--neg-text)" : "var(--pos-text)", display: "flex", gap: 6, alignItems: "center" }}>
          <Icon name={error ? "warning" : "check-circle"} size={14} /> {error || msg}
        </div>
      )}

      {!data.statements_only.on && (
        <div style={{ marginBottom: 16 }}>
          <StatementsOnly fmt={fmt} onChanged={() => { accountsAPI.review().then(setData).catch(() => {}); onChanged?.(); }} />
        </div>
      )}

      {clear && (
        <div className="card" style={{ textAlign: "center", padding: 28 }}>
          <Icon name="check-circle" size={28} style={{ color: "var(--pos-text)" }} />
          <div style={{ fontWeight: 600, marginTop: 8, color: "var(--text)" }}>All tidy</div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>No duplicates, nothing missed, and every transaction has a category.</div>
        </div>
      )}

      {data.duplicates.length > 0 && (
        <Section icon="repeat" title="Entered twice" count={data.duplicates.length}
          sub="The same amount a few days apart. When one copy came from a statement, that one stays and the typed-in one goes.">
          {sureDups.length > 1 && (
            <button className="btn-primary" style={{ ...btn, marginBottom: 10 }} disabled={!!busy}
              onClick={removeAll}>
              Remove all {sureDups.length} typed-in copies
            </button>
          )}
          {data.duplicates.map(d => (
            <div key={d.key} style={{ borderTop: "1px solid var(--border2)", padding: "8px 0", fontSize: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <div style={{ minWidth: 0 }}>
                  <b style={{ color: "var(--text)" }}>{fmt(d.amount)}</b>
                  <span style={{ color: "var(--muted)" }}> {d.kind === "income" ? "income" : "expense"} · {d.why}</span>
                  {d.entries.map(e => (
                    <div key={e.id} style={{ fontSize: 12, color: e.id === d.keep ? "var(--text)" : "var(--muted)" }}>
                      {e.id === d.keep ? "Keep" : "Remove"}: {e.title} · {day(e.date)} · {e.category}{e.from_statement ? " · from a statement" : " · typed in"}
                    </div>
                  ))}
                </div>
                <span style={{ display: "inline-flex", gap: 6 }}>
                  <button className="btn-primary" style={btn} disabled={!!busy}
                    onClick={() => act(d.key, { action: d.kind === "income" ? "remove_income" : "remove_expenses", ids: d.remove })}>Remove copy</button>
                  <button className="btn-secondary" style={btn} disabled={!!busy}
                    onClick={() => act(d.key, { action: "not_duplicate", merchant: d.key })}>Not a duplicate</button>
                </span>
              </div>
            </div>
          ))}
        </Section>
      )}

      {data.not_counted.length > 0 && (
        <Section icon="warning" title="Not counted anywhere" count={data.not_counted.length}
          sub={[data.not_counted.some(t => t.why === "purchase") && "Some shop purchases were taken for transfers between your accounts because a card payment had the same amount.",
            data.not_counted.some(t => t.why !== "purchase") && 'Some were marked "Already recorded" when imported, but that entry was deleted later.',
            "This money isn't in your expenses."].filter(Boolean).join(" ")}>
          {data.not_counted.map(t => (
            <div key={t.id} style={{ borderTop: "1px solid var(--border2)", padding: "8px 0", display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center", fontSize: 13 }}>
              <div>
                <b style={{ color: "var(--text)" }}>{t.title}</b> <span style={{ color: "var(--muted)" }}>{fmt(t.amount)} · {day(t.date)} · {t.account}</span>
              </div>
              <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                <CategoryPick categories={categories} busy={!!busy} label="Count it"
                  onPick={c => act(t.id, { action: "count", ids: [t.id], category: c, remember: false })} />
                <button className="btn-secondary" style={btn} disabled={!!busy} onClick={() => act(t.id, { action: "leave", ids: [t.id] })}>It's fine</button>
              </span>
            </div>
          ))}
        </Section>
      )}

      {data.ai_suggest && (
        <Section icon="sparkles" title="Check every category" count={recheck.length}
          sub="Aurora looks over every merchant you already have a category for and points out the ones that look filed wrong. Nothing changes until you accept.">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: recheck.length ? 10 : 0 }}>
            <button className="btn-secondary" style={btn} disabled={!!busy} onClick={() => act("recheck", { action: "recheck" })}>
              <Icon name="sparkles" size={12} /> {busy === "recheck" ? "Aurora is checking… (up to a minute)" : recheck.length ? "Check again" : "Ask Aurora to check"}
            </button>
            {recheck.length > 1 && (
              <button className="btn-primary" style={btn} disabled={!!busy}
                onClick={() => window.confirm(`Move all ${recheck.length} to Aurora's suggested category? Future statements follow the same.`) && act("recheck-all", { action: "recheck_accept_all" })}>
                Accept all ({recheck.length})
              </button>
            )}
          </div>
          {recheck.map(r => (
            <div key={r.merchant} style={{ borderTop: "1px solid var(--border2)", padding: "9px 0", fontSize: 13,
                                           display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ minWidth: 0 }}>
                <b style={{ color: "var(--text)" }}>{r.merchant}</b>{" "}
                <span style={{ color: "var(--muted)" }}>{fmt(r.total)} · {r.count} time{r.count === 1 ? "" : "s"}</span>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>
                  Now <b>{r.current}</b> → suggested <b style={{ color: "var(--accent-text)" }}>{r.suggested}</b>
                </div>
              </div>
              <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                <CategoryPick categories={categories} busy={!!busy} label="Move" initial={r.suggested}
                  onPick={c => act(`re:${r.merchant}`, { action: "recheck_accept", merchant: r.merchant, category: c })} />
                <button className="btn-ghost" style={btn} disabled={!!busy}
                  onClick={() => act(`re:${r.merchant}`, { action: "recheck_keep", merchant: r.merchant })}>Keep {r.current}</button>
              </span>
              <Rows rows={r.rows} fmt={fmt} />
            </div>
          ))}
        </Section>
      )}

      {sorts.length > 0 && (
        <Section icon="list-checks" title="Needs a decision" count={sorts.length}
          sub="Grouped by merchant across every month. A category you pick here applies to all of them and to future statements.">
          {(acceptable.length > 0 || (data.ai_suggest && unknown > 0)) && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              {acceptable.length > 0 && (
                <button className="btn-primary" style={btn} disabled={!!busy}
                  onClick={() => window.confirm(`Set ${acceptable.length} merchant${acceptable.length === 1 ? "" : "s"} saved as Other to the suggested category? Future statements follow the same.`) && acceptAll()}>
                  {busy === "accept-all" ? "Sorting…" : `Accept all suggestions (${acceptable.length})`}
                </button>
              )}
              {data.ai_suggest && unknown > 0 && (
                <button className="btn-secondary" style={btn} disabled={!!busy} onClick={() => act("suggest", { action: "suggest" })}>
                  <Icon name="sparkles" size={12} /> {busy === "suggest" ? "Aurora is looking…" : `Suggest the other ${unknown} with Aurora`}
                </button>
              )}
            </div>
          )}
          {shown.map(g => {
            const id = `${g.kind}:${g.merchant}`;
            const remember = !g.generic;
            return (
              <div key={id} style={{ borderTop: "1px solid var(--border2)", padding: "9px 0", fontSize: 13 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <div style={{ minWidth: 0 }}>
                    <b style={{ color: "var(--text)" }}>{g.merchant}</b>{" "}
                    <span style={{ color: "var(--muted)" }}>
                      {fmt(g.total)} · {g.count} time{g.count === 1 ? "" : "s"} · {span(g.first, g.last)}
                    </span>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      {g.kind === "uncategorized" ? "Saved as Other" : "Money out of the bank, not saved as spending"} · {g.accounts.join(", ")}
                      {g.generic && " · bank wording, so only these rows change"}
                    </div>
                    {g.suggested && (
                      <div style={{ fontSize: 12, marginTop: 3, color: "var(--accent-text)", display: "flex", gap: 4, alignItems: "center" }}>
                        <Icon name="sparkles" size={12} /> Suggested: <b>{g.suggested}</b>
                        <span style={{ color: "var(--muted)" }}>
                          {g.suggested_by === "history" ? "· how you've filed it before" : g.suggested_by === "ai" ? "· Aurora's guess" : "· from its name"}
                        </span>
                      </div>
                    )}
                  </div>
                  <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                    {g.kind === "uncategorized" ? (
                      <CategoryPick categories={categories} busy={!!busy} initial={g.suggested}
                        onPick={c => act(id, { action: "categorize", ids: g.ids, category: c, merchant: g.merchant, remember })} />
                    ) : (
                      <>
                        <CategoryPick categories={categories} busy={!!busy} label="Count as spending" initial={g.suggested}
                          onPick={c => act(id, { action: "count", ids: g.ids, category: c, merchant: g.merchant, remember })} />
                        <button className="btn-secondary" style={btn} disabled={!!busy}
                          onClick={() => act(id, { action: "not_spending", ids: g.ids, merchant: g.merchant, remember })}>My own money</button>
                      </>
                    )}
                    <button className="btn-ghost" style={btn} disabled={!!busy} onClick={() => act(id, { action: "leave", ids: g.ids })}>Leave it</button>
                  </span>
                  <Rows rows={g.rows} fmt={fmt} pick={r => (
                    <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                      <CategoryPick categories={categories} busy={!!busy} label={g.kind === "uncategorized" ? "Set this one" : "Count this one"}
                        onPick={c => act(id, { action: g.kind === "uncategorized" ? "categorize" : "count", ids: [r.id], category: c, merchant: g.merchant, remember: false })} />
                      <button className="btn-ghost" style={btn} disabled={!!busy} onClick={() => act(id, { action: "leave", ids: [r.id] })}>Leave this one</button>
                    </span>
                  )} />
                </div>
              </div>
            );
          })}
          {sorts.length > shown.length && (
            <button className="btn-secondary" style={{ ...btn, marginTop: 8 }} onClick={() => setShowAll(true)}>Show all {sorts.length}</button>
          )}
        </Section>
      )}
    </div>
  );
}
