import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "./Icon";
import { documentsAPI, financialPlannerAPI } from "../utils/api";

// Aurora reads a policy's own documents (statements, contract, illustration)
// and fills in its plan. The server sends her only the PDFs' text, with the
// user's name, policy numbers, address and contact details blanked out. Her reading streams into a code-style panel as she
// writes it; nothing is saved until the user looks it over and presses Save.

const MAX_DOCS = 4;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateLabel = iso => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return `${MONTHS[+m - 1]} ${+d}, ${y}`; };
const reduceMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// The panel is always dark, like a terminal, in either theme.
const T = { bg: "#0b1020", bar: "#121a30", line: "#1e2a47", text: "#d7def0", dim: "#7d8bb0", key: "#7cc4ff",
            str: "#9be3a1", num: "#ffc66d", punct: "#8892b0", ok: "#4ade80", err: "#f87171", accent: "#a78bfa" };

// One line of JSON, coloured: keys, strings, numbers, the rest.
function JsonLine({ text }) {
  const parts = [];
  const re = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false|null)/g;
  let last = 0, m, k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(<span key={k++} style={{ color: T.punct }}>{text.slice(last, m.index)}</span>);
    if (m[1]) {
      parts.push(<span key={k++} style={{ color: m[2] ? T.key : T.str }}>{m[1]}</span>);
      if (m[2]) parts.push(<span key={k++} style={{ color: T.punct }}>{m[2]}</span>);
    } else {
      parts.push(<span key={k++} style={{ color: m[3] ? T.num : T.accent }}>{m[0]}</span>);
    }
    last = re.lastIndex;
  }
  if (last < text.length) parts.push(<span key={k++} style={{ color: T.punct }}>{text.slice(last)}</span>);
  return <>{parts}</>;
}

// Aurora's words ("> ...") as narration, the ```json block as code.
function Transcript({ text, typing }) {
  const lines = text.split("\n");
  let inCode = false;
  return (
    <>
      {lines.map((line, i) => {
        const fence = line.trim().startsWith("```");
        if (fence) { inCode = !inCode; return <div key={i} style={{ color: T.dim, fontSize: 11, margin: "6px 0 2px" }}>{inCode ? "── data ──" : ""}</div>; }
        const last = i === lines.length - 1;
        const cursor = last && typing ? <span className="aurora-cursor" style={{ display: "inline-block", width: 7, height: 14, background: T.accent, verticalAlign: "text-bottom", marginLeft: 1 }} /> : null;
        if (inCode) return <div key={i} style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}><JsonLine text={line} />{cursor}</div>;
        if (line.startsWith(">")) {
          return (
            <div key={i} style={{ color: T.text, fontFamily: "inherit", margin: "2px 0" }}>
              <span style={{ color: T.accent, marginRight: 6 }}>✦</span>{line.replace(/^>\s?/, "")}{cursor}
            </div>
          );
        }
        return <div key={i} style={{ color: T.dim, minHeight: line ? undefined : 6 }}>{line}{cursor}</div>;
      })}
    </>
  );
}

export default function AuroraReader({ inv, onSaved, m }) {
  const [open, setOpen] = useState(false);
  const [docs, setDocs] = useState(null);
  const [picked, setPicked] = useState([]);
  const [phase, setPhase] = useState("pick");          // pick | reading | done | error
  const [steps, setSteps] = useState([]);
  const [text, setText] = useState("");                 // everything received
  const [shown, setShown] = useState(0);                // how much of it is typed out so far
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const abort = useRef(null);
  const scroller = useRef(null);
  const hasPlan = !!(inv.plan && inv.plan.coi);

  useEffect(() => {
    if (!open || docs) return;
    documentsAPI.list({ investment: inv.id }).then(list => {
      const readable = list.filter(d => d.content_type === "application/pdf");
      setDocs(readable);
      // The newest statement for a policy with a plan; its documents for one without.
      const first = hasPlan ? readable.filter(d => d.kind === "statement").slice(0, 1)
        : readable.filter(d => ["policy", "illustration", "statement"].includes(d.kind)).slice(0, MAX_DOCS);
      setPicked((first.length ? first : readable.slice(0, 1)).map(d => d.id));
    }).catch(() => setDocs([]));
  }, [open, docs, inv.id, hasPlan]);

  // Type the received text out steadily, so it reads like Aurora writing
  // even if the server sends it all at once.
  useEffect(() => {
    if (shown >= text.length) return;
    if (reduceMotion()) { setShown(text.length); return; }
    const id = setTimeout(() => setShown(s => Math.min(text.length, s + Math.max(2, Math.ceil((text.length - s) / 30)))), 16);
    return () => clearTimeout(id);
  }, [shown, text]);

  useEffect(() => { if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight; }, [shown, steps]);

  useEffect(() => () => abort.current?.abort(), []);

  async function start() {
    setPhase("reading"); setSteps([]); setText(""); setShown(0); setResult(null); setErr("");
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      await financialPlannerAPI.readPolicyDocuments(inv.id, picked, e => {
        if (e.t === "step") setSteps(s => [...s, e.text]);
        else if (e.t === "text") setText(t => t + e.text);
        else if (e.t === "done") { setResult(e); setPhase("done"); }
        else if (e.t === "error") { setErr(e.text); setPhase("error"); }
      }, ctrl.signal);
      setPhase(p => (p === "reading" ? "error" : p));
      setErr(e => e || "");
    } catch (e) {
      if (e.name === "AbortError") { setPhase("pick"); return; }
      setErr(e.message || "Aurora couldn't read it."); setPhase("error");
    }
  }

  async function save() {
    setSaving(true);
    try {
      onSaved(await financialPlannerAPI.updateInvestment(inv.id, { plan: result.plan }));
      setOpen(false); setPhase("pick"); setResult(null); setDocs(null);
    } catch (e) {
      setErr(e.message || "Couldn't save it."); setPhase("error");
    } finally { setSaving(false); }
  }

  const typing = phase === "reading" || shown < text.length;
  const visible = text.slice(0, shown);
  const sum = result?.summary;
  const pickedNames = useMemo(() => (docs || []).filter(d => picked.includes(d.id)).map(d => d.name), [docs, picked]);

  if (!open) {
    return (
      <button className="btn-secondary" onClick={() => setOpen(true)}
        style={{ marginTop: 12, marginLeft: 6, padding: "6px 12px", fontSize: 12, display: "inline-flex", alignItems: "center", gap: 5 }}>
        <Icon name="sparkles" size={13} /> Read with Aurora
      </button>
    );
  }

  return (
    <div style={{ marginTop: 12, border: "1px solid var(--border)", borderRadius: 12, padding: 12 }}>
      <style>{`@keyframes aurora-blink { 50% { opacity: 0 } } .aurora-cursor { animation: aurora-blink 1s step-end infinite }
               @keyframes aurora-spin { to { transform: rotate(360deg) } }`}</style>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Icon name="sparkles" size={14} /> Aurora reads your documents
        </div>
        <button className="btn-ghost" aria-label="Close" onClick={() => { abort.current?.abort(); setOpen(false); setPhase("pick"); }}
          style={{ padding: 4, color: "var(--muted)" }}><Icon name="x" size={14} /></button>
      </div>

      {phase === "pick" && (
        <>
          <div style={{ fontSize: 12, color: "var(--muted)", margin: "6px 0 10px" }}>
            {hasPlan ? "Pick the statements to read. Aurora adds their fund values and yearly figures to the plan."
              : "This policy has no plan yet. Pick its contract, illustration and a statement; Aurora sets up the plan from them."}
            {" "}Only the text goes to her, with your name, policy numbers, address and contact details hidden. You'll see what she found before anything is saved.
          </div>
          {docs === null ? <div style={{ fontSize: 12, color: "var(--muted)" }}>Loading documents...</div>
            : docs.length === 0 ? <div style={{ fontSize: 12, color: "var(--muted)" }}>No PDFs yet. Add the statement under Documents first.</div>
            : docs.map(d => (
              <label key={d.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, padding: "5px 0", cursor: "pointer" }}>
                <input type="checkbox" checked={picked.includes(d.id)}
                  disabled={!picked.includes(d.id) && picked.length >= MAX_DOCS}
                  onChange={e => setPicked(p => (e.target.checked ? [...p, d.id] : p.filter(x => x !== d.id)))} />
                <Icon name="file-text" size={13} />
                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.name}</span>
                <span style={{ fontSize: 11, color: "var(--muted)" }}>{d.kind}{d.doc_date ? ` · ${dateLabel(d.doc_date)}` : ""}</span>
              </label>
            ))}
          <button className="btn-primary" disabled={!picked.length} onClick={start}
            style={{ marginTop: 10, padding: "8px 14px", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Icon name="sparkles" size={13} /> Read {picked.length || ""} document{picked.length === 1 ? "" : "s"}
          </button>
        </>
      )}

      {phase !== "pick" && (
        <div style={{ marginTop: 10, background: T.bg, borderRadius: 10, overflow: "hidden", border: `1px solid ${T.line}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 12px", background: T.bar, borderBottom: `1px solid ${T.line}` }}>
            {["#f87171", "#fbbf24", "#4ade80"].map(c => <span key={c} style={{ width: 9, height: 9, borderRadius: 9, background: c, opacity: 0.85 }} />)}
            <span style={{ marginLeft: 8, fontSize: 11, color: T.dim, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
                           overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              aurora › reading {pickedNames.join(", ")}
            </span>
          </div>
          <div ref={scroller} role="log" aria-live="polite" aria-busy={typing}
            style={{ maxHeight: 340, overflowY: "auto", padding: "10px 14px", fontSize: 12.5, lineHeight: 1.6, color: T.text,
                     fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" }}>
            {steps.map((s, i) => {
              const current = phase === "reading" && i === steps.length - 1 && !text;
              return (
                <div key={i} style={{ color: current ? T.text : T.dim, display: "flex", alignItems: "center", gap: 8 }}>
                  {current
                    ? <span style={{ width: 10, height: 10, border: `2px solid ${T.accent}`, borderTopColor: "transparent", borderRadius: 10, display: "inline-block", animation: "aurora-spin 0.8s linear infinite" }} />
                    : <span style={{ color: s.startsWith("Hid your") || s.startsWith("Checked for personal") ? T.accent : T.ok, width: 10 }}>{s.startsWith("Hid your") || s.startsWith("Checked for personal") ? "⛨" : "✓"}</span>}
                  {s}{current ? "..." : ""}
                </div>
              );
            })}
            {visible && <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px dashed ${T.line}` }}><Transcript text={visible} typing={typing} /></div>}
            {phase === "error" && !typing && <div style={{ color: T.err, marginTop: 8 }}>✗ {err || "Something went wrong."}</div>}
            {phase === "done" && !typing && <div style={{ color: T.ok, marginTop: 8 }}>✓ Done. Checked and ready to save.</div>}
          </div>
        </div>
      )}

      {phase === "reading" && (
        <button className="btn-secondary" onClick={() => abort.current?.abort()} style={{ marginTop: 10, padding: "6px 12px", fontSize: 12 }}>Stop</button>
      )}

      {phase === "done" && !typing && sum && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{sum.whole_plan ? "The plan Aurora set up" : "What will be added"}</div>
          <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.7 }}>
            {sum.values_added > 0 && <div>• {sum.values_added} new fund value{sum.values_added === 1 ? "" : "s"}</div>}
            {sum.years_updated > 0 && <div>• {sum.years_updated} statement year{sum.years_updated === 1 ? "" : "s"} checked again</div>}
            {sum.years_added.map(y => (
              <div key={y.from}>• Policy year {dateLabel(y.from)} – {dateLabel(y.to)}: paid {m(y.premiums)}
                {y.charges !== null ? `, charges −${m(y.charges)}` : ""}{y.tax !== null ? `, tax −${m(y.tax)}` : ""}
                {y.growth !== null ? `, growth ${y.growth >= 0 ? "+" : "−"}${m(Math.abs(y.growth))}` : ""}, fund {m(y.fund_end)}</div>
            ))}
            {sum.latest && <div>• Latest fund value: <b style={{ color: "var(--text)" }}>{m(sum.latest.fund)}</b> on {dateLabel(sum.latest.date)}</div>}
            {!sum.values_added && !sum.years_added.length && !sum.whole_plan && <div>Nothing new: the plan already has these figures.</div>}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button className="btn-primary" disabled={saving} onClick={save} style={{ padding: "8px 14px", fontSize: 13 }}>
              {saving ? "Saving..." : "Save to the plan"}
            </button>
            <button className="btn-secondary" onClick={() => { setPhase("pick"); setResult(null); }} style={{ padding: "8px 12px", fontSize: 13 }}>Discard</button>
          </div>
          <div style={{ fontSize: 11, color: "var(--faint2)", marginTop: 6 }}>Aurora reads the files with AI; check the figures against your statement.</div>
        </div>
      )}
      {phase === "error" && !typing && (
        <button className="btn-secondary" onClick={() => setPhase("pick")} style={{ marginTop: 10, padding: "6px 12px", fontSize: 12, display: "inline-flex", alignItems: "center", gap: 5 }}>
          <Icon name="refresh" size={12} /> Try again
        </button>
      )}
    </div>
  );
}
