import { useCallback, useEffect, useState } from "react";
import Icon from "../components/Icon";
import DocumentsPanel from "../components/DocumentsPanel";
import { citizenAPI } from "../utils/api";

// Citizenship record: what a Canadian citizenship application asks for over the
// last 5 years. Trips outside Canada, time before PR, addresses, work and study,
// and the documents that go with them. The server does the day counting.

const day = iso => new Date(`${iso}T12:00:00`);
export const niceDate = iso => (iso ? day(iso).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" }) : "");
const range = (a, b, open = "now") => `${niceDate(a)} – ${b ? niceDate(b) : open}`;
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;

const REASONS = { vacation: "Vacation", family: "Family", work: "Work", study: "Study", other: "Other" };
const STATUSES = { work: "Work permit", study: "Study permit", visitor: "Visitor", protected: "Protected person", other: "Other" };
const DOCS = { passport: "Passport", pr_card: "PR card", travel_doc: "Other travel document" };
const ACTIVITY = { work: "Work", study: "Study", self: "Self-employed", none: "Not working", other: "Other" };

// Each list: its fields (in form order) and how one row reads.
const LISTS = {
  trips: {
    title: "Trips outside Canada", add: "Add a trip", empty: "No trips yet. Add every trip in the last 5 years, even a day in the US.",
    fields: [
      { k: "left", label: "Left Canada", type: "date", required: true },
      { k: "returned", label: "Back in Canada", type: "date", hint: "Leave blank if you're still away" },
      { k: "destination", label: "Where to", placeholder: "e.g. India" , required: true },
      { k: "reason", label: "Reason", options: REASONS },
      { k: "notes", label: "Notes", placeholder: "Optional", wide: true },
    ],
    line: t => ({ title: t.destination, sub: `${range(t.left, t.returned, "still away")} · ${REASONS[t.reason]}`,
                  right: t.days_away === null ? "" : plural(t.days_away, "day") }),
  },
  addresses: {
    title: "Addresses", add: "Add an address", empty: "Add every home you've lived in for the last 5 years.",
    fields: [
      { k: "street", label: "Street", placeholder: "Unit and street", required: true, wide: true },
      { k: "city", label: "City", required: true },
      { k: "region", label: "Province / state" },
      { k: "postal", label: "Postal code" },
      { k: "country", label: "Country", placeholder: "Canada" },
      { k: "start", label: "From", type: "date", required: true },
      { k: "end", label: "To", type: "date", hint: "Blank if you live here now" },
    ],
    line: a => ({ title: a.street, sub: `${[a.city, a.region, a.country].filter(Boolean).join(", ")} · ${range(a.start, a.end)}` }),
  },
  activities: {
    title: "Work and study", add: "Add work or study", empty: "Add jobs, schools and any time without either, so there are no gaps.",
    fields: [
      { k: "kind", label: "What", options: ACTIVITY },
      { k: "name", label: "Employer or school" },
      { k: "role", label: "Job title or program" },
      { k: "city", label: "City" },
      { k: "country", label: "Country", placeholder: "Canada" },
      { k: "start", label: "From", type: "date", required: true },
      { k: "end", label: "To", type: "date", hint: "Blank if you're still there" },
    ],
    line: a => ({ title: a.name || ACTIVITY[a.kind], sub: `${[a.role, ACTIVITY[a.kind], a.city].filter(Boolean).join(" · ")} · ${range(a.start, a.end)}` }),
  },
  passports: {
    title: "Passports and travel documents", add: "Add a document", empty: "The application asks for every passport and travel document you held in the last 5 years, including expired ones.",
    fields: [
      { k: "kind", label: "Type", options: DOCS },
      { k: "country", label: "Country", placeholder: "e.g. India" },
      { k: "number", label: "Number", hint: "Stored encrypted" },
      { k: "issued", label: "Issued", type: "date" },
      { k: "expires", label: "Expires", type: "date" },
    ],
    line: d => ({ title: `${DOCS[d.kind]}${d.country ? ` · ${d.country}` : ""}`,
                  sub: `${d.number ? `No. ${d.number} · ` : ""}${d.issued || d.expires ? range(d.issued, d.expires, "no expiry") : "No dates"}` }),
  },
  stays: {
    title: "In Canada before PR", add: "Add a permit", empty: "Came as a student or worker? Add each study or work permit (and any visitor time) before PR. Every day counts as half a day, up to 365.",
    fields: [
      { k: "status", label: "Status", options: STATUSES },
      { k: "start", label: "From", type: "date", required: true },
      { k: "end", label: "To", type: "date", hint: "Blank: until you became a PR" },
      { k: "notes", label: "Notes", placeholder: "Optional", wide: true },
    ],
    line: s => ({ title: STATUSES[s.status], sub: range(s.start, s.end, "PR date") }),
  },
};

const TABS = [["overview", "Overview"], ["trips", "Trips"], ["addresses", "Addresses"], ["activities", "Work & study"],
              ["stays", "Before PR"], ["passports", "Passports"], ["documents", "Documents"]];

export default function Citizenship() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState(() => { try { return sessionStorage.getItem("glacier_citizen_tab") || "overview"; } catch { return "overview"; } });

  const load = useCallback(() => citizenAPI.get().then(setData).catch(e => setErr(e.message || "Couldn't load your record.")), []);
  useEffect(() => { load(); }, [load]);
  const run = useCallback(async fn => {
    setErr("");
    try { setData(await fn()); return true; } catch (e) { setErr(e.message || "Something went wrong."); return false; }
  }, []);
  const pick = t => { setTab(t); try { sessionStorage.setItem("glacier_citizen_tab", t); } catch { /* private mode */ } };

  return (
    <div style={{ maxWidth: 720, margin: "0 auto" }}>
      <div className="page-head">
        <div>
          <div className="page-title">Citizenship</div>
          <div className="page-sub">Your travel, addresses and work for the last 5 years</div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {TABS.map(([id, label]) => (
          <button key={id} onClick={() => pick(id)} aria-pressed={tab === id}
            style={{ padding: "8px 14px", borderRadius: 100, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap",
                     border: `1px solid ${tab === id ? "var(--accent)" : "var(--border)"}`, minHeight: 38,
                     background: tab === id ? "var(--accent-bg)" : "transparent", color: tab === id ? "var(--accent-text)" : "var(--muted)" }}>
            {label}{data && LISTS[id] ? ` (${data[id].length})` : ""}
          </button>
        ))}
      </div>

      {err && <div className="card" style={{ color: "#dc2626", fontSize: 13, marginBottom: 10 }}>{err}</div>}
      {!data ? <div style={{ padding: 40, textAlign: "center", color: "var(--muted)" }}>{err ? "" : "Loading..."}</div>
        : tab === "overview" ? <Overview data={data} run={run} onOpen={pick} />
        : tab === "documents" ? (
          <div className="card">
            <div style={{ fontSize: 13, color: "var(--muted)" }}>
              Passport pages, PR card, landing papers (COPR), boarding passes and tickets. Stored encrypted.
            </div>
            <DocumentsPanel kinds={["identity", "travel"]} defaultKind="identity" />
          </div>
        )
        : <List kind={tab} rows={data[tab]} run={run} />}
    </div>
  );
}

// ── Overview: the count, key dates, gaps ──
function Overview({ data, run, onOpen }) {
  const c = data.counted;
  const [pr, setPr] = useState(data.pr_date || "");
  const pct = Math.min(100, Math.round(c.total / c.needed * 100));
  const gapList = [["addresses", "Addresses", data.gaps.addresses], ["activities", "Work and study", data.gaps.activities]];
  const [lang, setLang] = useState(data.language_proof || "");
  const filed = data.taxes.filed;
  const toggleYear = y => run(() => citizenAPI.save({ tax_years_filed: filed.includes(y) ? filed.filter(x => x !== y) : [...filed, y] }));
  const open = { days: null, taxes: null, language: null, addresses: "addresses", activities: "activities", police: "trips" };

  return (
    <>
      {data.pr_date && !data.has_stays && (
        <div className="card" style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12, borderColor: "var(--accent-border)", background: "var(--accent-bg)" }}>
          <Icon name="briefcase" size={18} color="var(--accent-text)" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Came as a student or worker?</div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>Days on a study or work permit before PR count as half days, up to 365. Add your permit dates.</div>
          </div>
          <button className="btn-primary" style={{ padding: "8px 14px", fontSize: 13, whiteSpace: "nowrap" }} onClick={() => onOpen("stays")}>Add</button>
        </div>
      )}

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="label">Ready to apply?</div>
        {data.checklist.map(c => (
          <button key={c.id} onClick={() => open[c.id] && onOpen(open[c.id])} disabled={!open[c.id]}
            style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, padding: "9px 0", background: "none", border: "none",
                     borderTop: "1px solid var(--subtle2)", cursor: open[c.id] ? "pointer" : "default", fontFamily: "inherit", color: "var(--text)", textAlign: "left" }}>
            <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: 10, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center",
                                             background: c.done ? "#16a34a" : "transparent", border: c.done ? "none" : "2px solid var(--border)" }}>
              {c.done && <Icon name="check" size={12} color="#fff" />}
            </span>
            <span style={{ flex: 1, fontSize: 14 }}>
              {c.id === "police" ? (c.done ? "No police certificates needed" : `Police certificate needed: ${c.note}`) : c.label}
            </span>
            </button>
        ))}
      </div>
      <div className="card" style={{ marginBottom: 12 }}>
        {!data.pr_date ? (
          <div style={{ fontSize: 14, marginBottom: 12 }}>Enter the day you became a permanent resident to start counting.</div>
        ) : (
          <>
            <div className="label">Days in Canada (last 5 years)</div>
            <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.6px" }}>
              {c.total.toLocaleString()} <span style={{ fontSize: 16, color: "var(--muted2)", fontWeight: 600 }}>of {c.needed.toLocaleString()}</span>
            </div>
            <div style={{ height: 8, borderRadius: 8, background: "var(--subtle2)", margin: "8px 0 10px", overflow: "hidden" }}>
              <div style={{ width: `${pct}%`, height: "100%", background: data.eligible_now ? "#16a34a" : "var(--accent)" }} />
            </div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>
              {data.eligible_now ? "You have enough days to apply now."
                : data.eligible_on ? <>Earliest date to apply: <span style={{ color: "var(--accent-text)" }}>{niceDate(data.eligible_on)}</span></>
                : "Not within the next 6 years with the trips entered."}
            </div>
            <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 4 }}>
              {plural(c.full_days, "day")} as a PR{c.half_credit ? ` + ${plural(c.half_credit, "day")} from before PR (half days)` : ""}
              {!data.eligible_now && ` · ${plural(c.left, "day")} to go`}.
              {data.eligible_on && !data.eligible_now && " Assumes you stay in Canada apart from the trips you've entered."}
            </div>
            {data.away_now && <div style={{ fontSize: 13, marginTop: 8, color: "#d97706" }}>You're away now ({data.away_now.destination}): these days don't count until you're back.</div>}
          </>
        )}
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end", marginTop: 14, flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 180px", maxWidth: 240 }}>
            <label className="label" htmlFor="pr-date">Became a PR on</label>
            <input id="pr-date" className="input" type="date" value={pr} onChange={e => setPr(e.target.value)} />
          </div>
          {pr !== (data.pr_date || "") && (
            <button className="btn-primary" style={{ padding: "10px 16px" }} onClick={() => run(() => citizenAPI.save({ pr_date: pr || null }))}>Save</button>
          )}
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="label">Gaps to fill (last 5 years)</div>
        {gapList.map(([kind, label, gaps]) => (
          <button key={kind} onClick={() => onOpen(kind)}
            style={{ display: "flex", width: "100%", justifyContent: "space-between", gap: 10, padding: "10px 0", background: "none", border: "none",
                     borderTop: "1px solid var(--subtle2)", cursor: "pointer", fontFamily: "inherit", color: "var(--text)", textAlign: "left" }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{label}</span>
            <span style={{ fontSize: 13, color: gaps.length ? "#d97706" : "#16a34a", fontWeight: 600 }}>
              {gaps.length === 0 ? "No gaps" : gaps.length === 1 ? `${niceDate(gaps[0].from)} – ${niceDate(gaps[0].to)}` : `${gaps.length} gaps`}
            </span>
          </button>
        ))}
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="label">Taxes filed ({filed.length} of {data.taxes.needed} needed)</div>
        <div style={{ fontSize: 12, color: "var(--muted2)", marginBottom: 8 }}>Tap each year you filed a tax return in Canada.</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {data.taxes.years.map(y => (
            <button key={y} onClick={() => toggleYear(y)} aria-pressed={filed.includes(y)}
              style={{ minHeight: 38, padding: "0 14px", borderRadius: 20, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                       background: filed.includes(y) ? "var(--accent-bg)" : "transparent", color: filed.includes(y) ? "var(--accent-text)" : "var(--text)",
                       border: `1px solid ${filed.includes(y) ? "var(--accent)" : "var(--border)"}` }}>
              {filed.includes(y) ? "✓ " : ""}{y}
            </button>
          ))}
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <label className="label" htmlFor="lang-proof">Proof of English or French</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input id="lang-proof" className="input" style={{ flex: "1 1 220px" }} value={lang} onChange={e => setLang(e.target.value)}
            placeholder="e.g. Diploma, college name, 2022" />
          {lang !== (data.language_proof || "") && (
            <button className="btn-primary" style={{ padding: "10px 16px" }} onClick={() => run(() => citizenAPI.save({ language_proof: lang }))}>Save</button>
          )}
        </div>
        <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 4 }}>
          A diploma or degree from a Canadian college or university taught in English or French usually counts, as do approved test results (CELPIP, IELTS General). Keep a copy under Documents.
        </div>
      </div>

      {data.countries.length > 0 && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="label">Days outside Canada by country (last 5 years)</div>
          {data.countries.map(r => (
            <div key={r.country} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderTop: "1px solid var(--subtle2)", fontSize: 14 }}>
              <span>{r.country}</span>
              <span style={{ fontWeight: 600, color: data.police.some(x => x.country === r.country) ? "#d97706" : "var(--text)" }}>{plural(r.days, "day")}</span>
            </div>
          ))}
          {data.police.length > 0 && (
            <div style={{ fontSize: 12, color: "var(--muted2)", marginTop: 6 }}>
              Police certificates are for a stay of 183 days or more in a row in one country in the last 4 years (shown in the checklist above).
            </div>
          )}
        </div>
      )}

      <div style={{ fontSize: 11, color: "var(--muted2)", lineHeight: 1.5 }}>
        Counted the way IRCC's physical presence calculator does: the 5 years before the day you apply, the days you leave
        and come back count as in Canada, and days before PR count as half (up to 365). Check with IRCC's own calculator before you apply.
      </div>
    </>
  );
}

// ── One list (trips, addresses, ...) with add / edit / delete ──
function List({ kind, rows, run }) {
  const spec = LISTS[kind];
  const [editing, setEditing] = useState(null);          // null, "new" or a row

  async function save(values) {
    const ok = await run(() => editing === "new" ? citizenAPI.add(kind, values) : citizenAPI.update(kind, editing.id, values));
    if (ok) setEditing(null);
  }

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 6 }}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>{spec.title}</div>
        {editing === null && (
          <button className="btn-primary" style={{ padding: "8px 14px", fontSize: 13 }} onClick={() => setEditing("new")}>
            <Icon name="plus" size={14} /> {spec.add}
          </button>
        )}
      </div>
      {editing === "new" && <Form spec={spec} onSave={save} onCancel={() => setEditing(null)} />}
      {rows.length === 0 && editing === null && <div style={{ fontSize: 13, color: "var(--muted)", padding: "8px 0" }}>{spec.empty}</div>}
      {rows.map(r => editing && editing.id === r.id ? (
        <Form key={r.id} spec={spec} row={r} onSave={save} onCancel={() => setEditing(null)}
          onDelete={() => window.confirm("Delete this entry?") && run(() => citizenAPI.remove(kind, r.id)).then(ok => ok && setEditing(null))} />
      ) : (
        <Row key={r.id} line={spec.line(r)} onClick={() => setEditing(r)} />
      ))}
    </div>
  );
}

function Row({ line, onClick }) {
  return (
    <button onClick={onClick} aria-label={`Edit ${line.title}`}
      style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, padding: "10px 0", background: "none", border: "none",
               borderTop: "1px solid var(--subtle2)", cursor: "pointer", fontFamily: "inherit", color: "var(--text)", textAlign: "left" }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 14, fontWeight: 600, overflowWrap: "anywhere" }}>{line.title}</span>
        <span style={{ display: "block", fontSize: 12, color: "var(--muted2)", marginTop: 1 }}>{line.sub}</span>
      </span>
      {line.right && <span style={{ fontSize: 13, fontWeight: 700, whiteSpace: "nowrap" }}>{line.right}</span>}
      <Icon name="pencil" size={13} color="var(--muted)" />
    </button>
  );
}

function Form({ spec, row, onSave, onCancel, onDelete }) {
  const [v, setV] = useState(() => Object.fromEntries(spec.fields.map(f => [f.k, row ? (row[f.k] ?? "") : f.options ? Object.keys(f.options)[0] : ""])));
  const [busy, setBusy] = useState(false);
  const missing = spec.fields.filter(f => f.required && !String(v[f.k] || "").trim());

  async function submit(e) {
    e.preventDefault();
    if (missing.length) return;
    setBusy(true);
    await onSave(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === "" ? null : x])));
    setBusy(false);
  }

  return (
    <form onSubmit={submit} style={{ borderTop: "1px solid var(--subtle2)", padding: "12px 0" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
        {spec.fields.map(f => (
          <div key={f.k} style={f.wide ? { gridColumn: "1 / -1" } : undefined}>
            <label className="label" htmlFor={`f-${f.k}`}>{f.label}</label>
            {f.options ? (
              <select id={`f-${f.k}`} className="input" value={v[f.k]} onChange={e => setV({ ...v, [f.k]: e.target.value })}>
                {Object.entries(f.options).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            ) : (
              <input id={`f-${f.k}`} className="input" type={f.type || "text"} value={v[f.k]} placeholder={f.placeholder}
                onChange={e => setV({ ...v, [f.k]: e.target.value })} />
            )}
            {f.hint && <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 3 }}>{f.hint}</div>}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <button type="submit" className="btn-primary" disabled={busy || missing.length > 0} style={{ padding: "9px 16px" }}>
          {busy ? "Saving..." : "Save"}
        </button>
        <button type="button" className="btn-secondary" style={{ padding: "9px 16px" }} onClick={onCancel}>Cancel</button>
        {onDelete && (
          <button type="button" className="btn-ghost" style={{ padding: "9px 12px", color: "#dc2626", marginLeft: "auto" }} onClick={onDelete}>
            <Icon name="trash" size={14} /> Delete
          </button>
        )}
      </div>
    </form>
  );
}
