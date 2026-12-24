import { useMemo, useRef, useState } from "react";
import Icon from "./Icon";
import { CATEGORIES } from "../constants/categories";
import { INCOME_CATEGORIES } from "../hooks/useIncome";
import { documentsAPI, statementsAPI } from "../utils/api";

// Upload one or more bank/card statements (PDF, CSV, OFX, QFX), review the parsed
// rows, then import the ones that are ticked. The backend guesses categories
// and flags transfers (including ones between the user's own accounts across
// statements) and likely duplicates; those start unticked.
// Each statement is also saved to an account (detected, or chosen here) with
// all of its rows, for the Accounts page.

const EXPENSE_NAMES = CATEGORIES.map(c => c.name);
const FILE_COLORS   = ["var(--accent)", "#059669", "#d97706", "#db2777", "#0891b2", "#7c3aed"];
const INCOME_NAMES  = INCOME_CATEGORIES.map(c => c.name);

const cellStyle = { padding: "8px 10px", borderBottom: "1px solid var(--subtle2)", fontSize: 13, verticalAlign: "middle" };
const selectStyle = {
  background: "var(--card)", color: "var(--text)", border: "1px solid var(--border)",
  borderRadius: 6, padding: "5px 6px", fontSize: 12, fontFamily: "inherit", maxWidth: 160,
};

const ACCOUNT_KINDS = [
  { id: "chequing", label: "Chequing" }, { id: "savings", label: "Savings" },
  { id: "credit_card", label: "Credit card" }, { id: "other", label: "Other" },
];

// Which account a statement belongs to: one of the user's accounts, or a new
// one (named from what was detected, editable).
function AccountPicker({ value, onChange, accounts, guesses }) {
  const selected = value.id ? `a:${value.id}` : "new";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <Icon name="landmark" size={12} style={{ color: "var(--muted)" }} />
      <select style={selectStyle} value={selected} aria-label="Account"
        onChange={e => {
          const v = e.target.value;
          if (v.startsWith("a:")) onChange({ id: Number(v.slice(2)) });
          else if (v.startsWith("g:")) onChange({ ...guesses[Number(v.slice(2))] });
          else onChange({ name: value.name || "", kind: value.kind || "other", institution: "", last4: "" });
        }}>
        {accounts.map(a => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}
        {guesses.map((g, i) => !value.id && g.name === value.name ? null :
          <option key={`g${i}`} value={`g:${i}`}>New: {g.name}</option>)}
        <option value="new">{value.id ? "New account…" : `New: ${value.name || "…"}`}</option>
      </select>
      {!value.id && (
        <>
          <input value={value.name} onChange={e => onChange({ ...value, name: e.target.value })}
            placeholder="Account name" aria-label="New account name"
            style={{ ...selectStyle, maxWidth: 190 }} />
          <select style={selectStyle} value={value.kind} aria-label="Account type"
            onChange={e => onChange({ ...value, kind: e.target.value })}>
            {ACCOUNT_KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </>
      )}
    </span>
  );
}

function Badge({ color, children }) {
  return (
    <span style={{
      display: "inline-block", fontSize: 10, fontWeight: 700, color,
      background: `${color}14`, border: `1px solid ${color}40`,
      borderRadius: 4, padding: "0 5px", marginLeft: 6, whiteSpace: "nowrap",
    }}>{children}</span>
  );
}

export default function ImportStatementModal({ onClose, onImported, formatAmount }) {
  const [step,     setStep]     = useState("upload");   // upload | review
  const [busy,     setBusy]     = useState(false);
  const [error,    setError]    = useState("");
  const originals = useRef([]);                          // the picked files, kept as Documents after import
  const [preview,  setPreview]  = useState(null);
  const [flips,    setFlips]    = useState({});          // file index -> purchases are positive
  const [edits,    setEdits]    = useState({});          // row id -> { include?, kind?, category?, title?, tick? }
  const [assign,   setAssign]   = useState({});          // file index -> { id } | { name, kind, institution, last4 }
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef(null);

  const fmt = v => formatAmount ? formatAmount(parseFloat(v) || 0) : `$${(parseFloat(v) || 0).toFixed(2)}`;

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    originals.current = files;
    setError("");
    setBusy(true);
    try {
      const data = await statementsAPI.preview(files);
      setPreview(data);
      setFlips(Object.fromEntries(data.files.map((f, i) => [i, f.suggest_flip])));
      setAssign(Object.fromEntries(data.files.map((f, i) => [i, f.account_id ? { id: f.account_id, institution: f.account_guess.institution, last4: f.account_guess.last4 } : { ...f.account_guess }])));
      setEdits({});
      setStep("review");
    } catch (err) {
      setError(err.message || "Couldn't read that file.");
    } finally {
      setBusy(false);
    }
  }

  // Effective state of each row = backend guess, adjusted by the flip toggle,
  // then by anything the user changed.
  const rows = useMemo(() => {
    if (!preview) return [];
    return preview.rows.map(r => {
      const moneyOut = (parseFloat(r.signed_amount) < 0) !== !!flips[r.file];
      const e = edits[r.id] || {};
      const kind = e.kind || (moneyOut ? "expense" : "income");
      const duplicate = kind === "expense" ? r.duplicate_expense : r.duplicate_income;
      const category = e.category && e.kind === kind
        ? e.category
        : (kind === "expense" ? r.expense_category : r.income_category);
      // Money in that isn't pay, a benefit or an ATM deposit starts unticked (tick it to keep it as income).
      const notIncome = kind === "income" && r.not_income;
      const charge = kind === "expense" && r.not_expense;      // interest or a fee
      const include = e.include ?? (!r.is_transfer && !r.transfer_match && !duplicate && !notIncome && !charge);
      const title = e.title ?? r.title;
      const tick = !!r.checklist_match && (e.tick ?? true);
      return { ...r, kind, duplicate, category, include, title, tick };
    });
  }, [preview, flips, edits]);

  function edit(id, change) {
    setEdits(prev => ({ ...prev, [id]: { ...prev[id], ...change } }));
  }

  function setAll(include) {
    setEdits(prev => {
      const next = { ...prev };
      rows.forEach(r => { next[r.id] = { ...next[r.id], include }; });
      return next;
    });
  }

  const selected   = rows.filter(r => r.include);
  const pairCount  = rows.filter(r => r.transfer_match?.type === "pair").length / 2;
  const earlierHalves = rows.filter(r => r.transfer_match?.type === "existing");
  const ticks      = rows.filter(r => r.tick);
  // A card purchase isn't an expense: the payment to the card from the bank is.
  const onCard     = i => (assign[i]?.id ? (preview?.accounts || []).find(a => a.id === assign[i].id)?.kind
                                         : assign[i]?.kind) === "credit_card";
  const cardBuys   = selected.filter(r => r.kind === "expense" && onCard(r.file));
  const expenses   = selected.filter(r => r.kind === "expense" && !onCard(r.file));
  const income     = selected.filter(r => r.kind === "income");
  const sum        = list => list.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
  // Distinct new accounts detected across the files, so several statements
  // can go to the same new account.
  const guesses = useMemo(() => {
    const seen = new Map();
    (preview?.files || []).forEach(f => { if (!f.account_id && !seen.has(f.account_guess.name)) seen.set(f.account_guess.name, f.account_guess); });
    return [...seen.values()];
  }, [preview]);
  const unnamed = preview ? preview.files.some((f, i) => !assign[i]?.id && !assign[i]?.name?.trim()) : false;

  async function handleImport() {
    setError("");
    setBusy(true);
    try {
      const statements = preview.files.map((f, i) => ({
        filename: f.filename, file_hash: f.file_hash,
        period_start: f.period_start, period_end: f.period_end, summary: f.summary,
        account: assign[i]?.id ? { id: assign[i].id, institution: assign[i].institution, last4: assign[i].last4 } : { ...assign[i], name: assign[i].name.trim() },
        transactions: rows.filter(r => r.file === i).map(r => {
          const moneyOut = (parseFloat(r.signed_amount) < 0) !== !!flips[r.file];
          const title = r.title.trim() || r.raw_description;
          return {
            date: r.date, description: r.raw_description, title,
            amount: moneyOut ? `-${r.amount}` : r.amount,
            category: r.kind === "expense" ? r.category : r.expense_category,
            kind: r.transfer_match || r.is_transfer ? "transfer" : r.duplicate ? "duplicate" : "skipped",
            ...(r.include ? { import: { kind: r.kind, title, category: r.category } } : {}),
          };
        }),
      }));
      const result = await statementsAPI.importStatements(statements, ticks.map(r => r.checklist_match.id));
      // Keep the original PDFs too (Accounts > Statements > Documents). The server
      // links each one to its statement; a failure here doesn't affect the import.
      originals.current.filter(f => /\.pdf$/i.test(f.name))
        .forEach(f => documentsAPI.upload(f, { kind: "statement" }).catch(() => {}));
      onImported(result);
    } catch (err) {
      setError(err.message || "Import failed — nothing was saved.");
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal-box" style={{ maxWidth: step === "review" ? 960 : 520, display: "flex", flexDirection: "column" }}>
        <div className="modal-handle" />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div className="modal-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Icon name="download" size={18} /> Import statement
          </div>
          <button onClick={onClose} disabled={busy} aria-label="Close"
            style={{ background: "transparent", border: "none", color: "var(--muted)", cursor: "pointer", padding: 4 }}>
            <Icon name="x" size={18} />
          </button>
        </div>

        {error && (
          <div style={{ background: "var(--neg-bg)", border: "1px solid var(--neg-border)", color: "#e11d48", borderRadius: 8,
                        padding: "10px 12px", fontSize: 13, margin: "8px 0 12px", display: "flex", gap: 8, alignItems: "center" }}>
            <Icon name="warning" size={15} /> {error}
          </div>
        )}

        {/* ── Step 1: upload ── */}
        {step === "upload" && (
          <>
            <div
              onClick={() => !busy && fileInput.current?.click()}
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={e => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
              role="button" tabIndex={0}
              onKeyDown={e => (e.key === "Enter" || e.key === " ") && fileInput.current?.click()}
              style={{
                border: `2px dashed ${dragOver ? "var(--accent)" : "var(--border)"}`,
                background: dragOver ? "color-mix(in srgb, var(--accent) 5%, transparent)" : "var(--bg)",
                borderRadius: 12, padding: "36px 20px", textAlign: "center", cursor: busy ? "wait" : "pointer",
                margin: "8px 0 16px",
              }}
            >
              <div style={{ color: "var(--accent-text)", marginBottom: 10 }}>
                <Icon name={busy ? "loader" : "receipt"} size={32} className={busy ? "spin" : undefined} />
              </div>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
                {busy ? "Reading your statements..." : "Drop statements here, or click to choose"}
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)" }}>PDF, CSV, OFX or QFX · up to 50 files, 5 MB each</div>
              <input
                ref={fileInput} type="file" accept=".pdf,.csv,.ofx,.qfx,.txt" multiple hidden
                onChange={e => { handleFiles(e.target.files); e.target.value = ""; }}
              />
            </div>
            <div style={{ fontSize: 12, color: "var(--muted2)", lineHeight: 1.6 }}>
              <strong>How to get one:</strong> in your bank's online banking, open the account or card,
              save the <em>PDF statement</em> — or, for the most reliable import, choose
              <em>Download transactions</em> and pick <em>CSV</em> (or <em>Quicken / QFX</em>).
              <br />
              <strong>Tip:</strong> add all your accounts and cards for the same period together —
              money moved between your own accounts is then matched up and skipped, so it isn't counted twice.
              Every statement is also kept under its account (see <em>Accounts</em>) with all its transactions.
              Nothing is saved until you review and confirm.
            </div>
          </>
        )}

        {/* ── Step 2: review ── */}
        {step === "review" && preview && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, margin: "4px 0 12px" }}>
              <div style={{ fontSize: 13, color: "var(--muted)" }}>
                {rows.length} transactions from {preview.files.length} statement{preview.files.length === 1 ? "" : "s"}
                {pairCount > 0 && <> · <strong style={{ color: "#7c3aed" }}>{pairCount} transfer{pairCount === 1 ? "" : "s"} between your accounts</strong></>}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn-secondary" style={{ padding: "5px 10px", fontSize: 12 }} onClick={() => setAll(true)}>Select all</button>
                <button className="btn-secondary" style={{ padding: "5px 10px", fontSize: 12 }} onClick={() => setAll(false)}>Select none</button>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 10 }}>
              {preview.files.map((f, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 12,
                                      paddingBottom: 6, borderBottom: "1px solid var(--subtle2)" }}>
                  <span style={{ fontWeight: 700, color: FILE_COLORS[i % FILE_COLORS.length], display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <Icon name="receipt" size={12} /> {f.filename}
                  </span>
                  <span style={{ color: "var(--muted)" }}>{f.count} rows</span>
                  <label style={{ display: "flex", alignItems: "center", gap: 5, cursor: "pointer", color: "var(--muted2)" }}
                    title="Tick this if purchases are showing up as income (common on credit-card statements)">
                    <input type="checkbox" checked={!!flips[i]}
                      onChange={e => {
                        const on = e.target.checked;
                        setFlips(prev => ({ ...prev, [i]: on }));
                        setEdits(prev => Object.fromEntries(Object.entries(prev).filter(([id]) => preview.rows[id]?.file !== i)));
                      }} />
                    Purchases are positive numbers{f.suggest_flip ? " (detected)" : ""}
                  </label>
                  <span style={{ color: "var(--muted)" }}>{f.period_start} – {f.period_end}</span>
                  {assign[i] && (
                    <AccountPicker value={assign[i]} accounts={preview.accounts || []} guesses={guesses}
                      onChange={v => setAssign(prev => ({ ...prev, [i]: v }))} />
                  )}
                  {f.already_uploaded && (
                    <Badge color="#d97706">Uploaded before ({f.already_uploaded.date}) — importing again updates it on {f.already_uploaded.account}</Badge>
                  )}
                </div>
              ))}
            </div>

            {preview.skipped?.length > 0 && (
              <div style={{ fontSize: 12, color: "var(--warn-text)", background: "rgba(217,119,6,0.08)", border: "1px solid rgba(217,119,6,0.3)",
                            borderRadius: 8, padding: "8px 12px", marginBottom: 10, lineHeight: 1.5 }}>
                <strong>Couldn't read {preview.skipped.length === 1 ? "1 file" : `${preview.skipped.length} files`}</strong> — the rest are below.
                {preview.skipped.map(s => (
                  <div key={s.filename} style={{ display: "flex", gap: 6, marginTop: 2 }}>
                    <Icon name="warning" size={12} style={{ marginTop: 3 }} />
                    <span><strong>{s.filename}:</strong> {s.error}</span>
                  </div>
                ))}
              </div>
            )}

            {earlierHalves.length > 0 && (
              <div style={{ fontSize: 12, color: "#7c3aed", background: "rgba(124,58,237,0.07)", border: "1px solid rgba(124,58,237,0.25)",
                            borderRadius: 8, padding: "8px 12px", marginBottom: 10, lineHeight: 1.5 }}>
                {earlierHalves.length} transfer{earlierHalves.length === 1 ? "" : "s"} here match{earlierHalves.length === 1 ? "es" : ""} something
                you imported before (e.g. "{earlierHalves[0].transfer_match.title}", {earlierHalves[0].transfer_match.date}). If that was
                money moving between your own accounts, delete the earlier entry too so it isn't counted as spending or income.
              </div>
            )}

            <div style={{ overflow: "auto", maxHeight: "50vh", border: "1px solid var(--border)", borderRadius: 10 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 680 }}>
                <thead style={{ position: "sticky", top: 0, background: "var(--subtle)", zIndex: 1 }}>
                  <tr>
                    {["", "Date", "Description", "Type", "Category", "Amount"].map((h, i) => (
                      <th key={i} style={{ ...cellStyle, fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase",
                                           letterSpacing: "0.5px", textAlign: i === 5 ? "right" : "left" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => {
                    const names = r.kind === "expense" ? EXPENSE_NAMES : INCOME_NAMES;
                    const options = names.includes(r.category) ? names : [r.category, ...names];
                    return (
                      <tr key={r.id} style={{ opacity: r.include ? 1 : 0.5 }}>
                        <td style={cellStyle}>
                          <input type="checkbox" checked={r.include} aria-label={`Include ${r.title}`}
                            onChange={e => edit(r.id, { include: e.target.checked })} />
                        </td>
                        <td style={{ ...cellStyle, color: "var(--muted)", whiteSpace: "nowrap" }}>{r.date}</td>
                        <td style={cellStyle}>
                          {preview.files.length > 1 && (
                            <span style={{ display: "block", fontSize: 10, fontWeight: 700, color: FILE_COLORS[r.file % FILE_COLORS.length] }}>
                              {preview.files[r.file]?.filename}
                            </span>
                          )}
                          <input
                            value={r.title} aria-label="Description" title={`Bank description: ${r.raw_description}`}
                            onChange={e => edit(r.id, { title: e.target.value })}
                            style={{
                              display: "block", width: "100%", minWidth: 160, fontWeight: 600, fontSize: 13,
                              fontFamily: "inherit", color: "var(--text)", background: "transparent",
                              border: "1px solid transparent", borderRadius: 6, padding: "3px 6px", margin: "0 -6px",
                            }}
                            onFocus={e => { e.target.style.borderColor = "var(--border)"; e.target.style.background = "var(--card)"; }}
                            onBlur={e => { e.target.style.borderColor = "transparent"; e.target.style.background = "transparent"; }}
                          />
                          {r.checklist_match && (
                            <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 600,
                                            color: "#059669", marginTop: 3, cursor: "pointer" }}
                              title={`Unticked in your ${r.checklist_match.month} Planner checklist`}>
                              <input type="checkbox" checked={r.tick} onChange={e => edit(r.id, { tick: e.target.checked })} />
                              <Icon name="list-checks" size={12} /> Tick "{r.checklist_match.label}" in Planner
                            </label>
                          )}
                          {r.transfer_match?.type === "pair" && (
                            <span title={`Matches "${r.transfer_match.title}" on ${r.transfer_match.date} in ${preview.files[r.transfer_match.file]?.filename}`}>
                              <Badge color="#7c3aed">Transfer between your accounts</Badge>
                            </span>
                          )}
                          {r.transfer_match?.type === "existing" && (
                            <span title={`You imported "${r.transfer_match.title}" (${r.transfer_match.date}) as ${r.transfer_match.kind} earlier`}>
                              <Badge color="#7c3aed">Other half imported earlier</Badge>
                            </span>
                          )}
                          {r.is_transfer && !r.transfer_match && <Badge color="#7c3aed">Transfer</Badge>}
                          {r.kind === "income" && r.not_income === "refund" && (
                            <span title="A refund or reversal — it lowers your spending instead of counting as income"><Badge color="#0891b2">Refund</Badge></span>
                          )}
                          {r.kind === "expense" && r.not_expense && (
                            <span title="Interest or a fee — not counted as an expense (tick it to keep it)"><Badge color="#64748b">Interest / fee</Badge></span>
                          )}
                          {r.kind === "income" && r.not_income === "friend" && (
                            <span title="A friend (your rule): not income. Tick it to keep it as income"><Badge color="#64748b">From a friend</Badge></span>
                          )}
                          {r.kind === "income" && r.not_income === "other" && (
                            <span title="Not pay, a government benefit or an ATM deposit — tick it if it is income"><Badge color="#64748b">Not income</Badge></span>
                          )}
                          {r.duplicate && <Badge color="#d97706">Possible duplicate</Badge>}
                        </td>
                        <td style={cellStyle}>
                          <select style={selectStyle} value={r.kind} aria-label="Type"
                            onChange={e => edit(r.id, { kind: e.target.value, category: undefined })}>
                            <option value="expense">Expense</option>
                            <option value="income">Income</option>
                          </select>
                        </td>
                        <td style={cellStyle}>
                          <select style={selectStyle} value={r.category} aria-label="Category"
                            onChange={e => edit(r.id, { kind: r.kind, category: e.target.value })}>
                            {options.map(c => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </td>
                        <td style={{ ...cellStyle, textAlign: "right", fontWeight: 700, whiteSpace: "nowrap",
                                     color: r.kind === "expense" ? "#e11d48" : "#059669" }}>
                          {r.kind === "expense" ? "−" : "+"}{fmt(r.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
              <div style={{ fontSize: 13, color: "var(--muted2)" }}>
                {expenses.length} expense{expenses.length === 1 ? "" : "s"} ({fmt(sum(expenses))})
                {cardBuys.length > 0 && <span title="Card purchases go to Analytics → Cards. The payment to the card from your bank is what counts as spending.">
                  {" · "}{cardBuys.length} card purchase{cardBuys.length === 1 ? "" : "s"} ({fmt(sum(cardBuys))}, under Cards)</span>}
                {" · "}{income.length} income ({fmt(sum(income))})
                {rows.length - selected.length > 0 && ` · ${rows.length - selected.length} skipped`}
                {ticks.length > 0 && <> · <strong style={{ color: "#059669" }}>{ticks.length} Planner item{ticks.length === 1 ? "" : "s"} to tick</strong></>}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn-secondary" onClick={() => { setStep("upload"); setPreview(null); setError(""); }} disabled={busy}>
                  Choose another file
                </button>
                <button className="btn-primary" onClick={handleImport} disabled={busy || rows.length === 0 || unnamed}
                  title={unnamed ? "Name the new account for each statement" : undefined}
                  style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {busy ? "Importing..." : selected.length
                    ? `Import ${selected.length} transaction${selected.length === 1 ? "" : "s"}`
                    : `Save ${preview.files.length} statement${preview.files.length === 1 ? "" : "s"}`}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
