import { useEffect, useState } from "react";
import { WIDGET_URL, widgetAPI } from "../utils/api";

// Profile → Widget: a home-screen widget on the iPhone through the free
// Scriptable app. Glacier makes a private key that can only read the widget's
// numbers; the script below (with the key in it) is pasted into Scriptable.

const SCRIPT = `// Glacier home-screen widget (for the Scriptable app).
// It draws what Glacier sends, so the look updates without pasting this again.
const KEY = "__KEY__";
const API = "__API__";
const APP = "__APP__";

const C = { bg1: "#0b1220", bg2: "#16213a", text: "#f1f5f9", muted: "#8b9bb4", faint: "#2a3754",
            accent: "#7dd3fc", pos: "#4ade80", neg: "#f1f5f9", bad: "#f87171" };
const tone = t => new Color(C[t] || C.text);
const family = config.widgetFamily || "large";
const compact = family === "small";

const w = new ListWidget();
const g = new LinearGradient();
g.colors = [new Color(C.bg1), new Color(C.bg2)];
g.locations = [0, 1];
w.backgroundGradient = g;
w.url = APP;
w.setPadding(14, 16, 12, 16);

function text(stack, s, pts, color, weight) {
  const t = stack.addText(String(s));
  t.font = weight === "bold" ? Font.boldSystemFont(pts) : weight === "semi" ? Font.semiboldSystemFont(pts)
         : weight === "round" ? Font.boldRoundedSystemFont(pts) : Font.systemFont(pts);
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}

const parts = {
  head(p) {
    const h = w.addStack(); h.centerAlignContent();
    text(h, p.left, 10, tone("accent"), "bold");
    h.addSpacer();
    text(h, p.right, 10, tone("muted"), "semi");
    w.addSpacer(compact ? 6 : 8);
  },
  kpis(p) {
    const row = w.addStack(); row.topAlignContent();
    p.items.forEach((k, i) => {
      if (i) row.addSpacer(14);
      const col = row.addStack(); col.layoutVertically();
      text(col, k.label.toUpperCase(), 9, tone("muted"), "semi");
      col.addSpacer(1);
      text(col, k.value, i === 0 && !compact ? 26 : compact ? 24 : 20, k.tone === "pos" ? tone("pos") : tone("text"), "round");
      if (k.note) text(col, k.note, 10, tone(k.tone === "bad" ? "bad" : k.tone === "pos" ? "pos" : "muted"), k.tone === "bad" ? "semi" : null);
      if (i < p.items.length - 1) row.addSpacer();
    });
    w.addSpacer(6);
  },
  divider() {
    const d = w.addStack(); d.backgroundColor = tone("faint"); d.size = new Size(0, 1);
    const fill = d.addStack(); fill.addSpacer();
    w.addSpacer(6);
  },
  section(p) { text(w, p.text, 9, tone("muted"), "semi"); w.addSpacer(4); },
  row(p) {
    const r = w.addStack(); r.centerAlignContent();
    const dot = r.addStack(); dot.size = new Size(6, 6); dot.cornerRadius = 3;
    dot.backgroundColor = p.tone === "pos" ? tone("pos") : p.tone === "muted" ? tone("faint") : tone("muted");
    r.addSpacer(7);
    text(r, p.left, compact ? 11 : 12, p.tone === "muted" ? tone("muted") : tone("text"), "semi");
    r.addSpacer();
    if (p.mid && !compact) { const m = text(r, p.mid, 11, tone("muted")); r.addSpacer(10); }
    if (p.right) text(r, p.right, 12, p.tone === "pos" ? tone("pos") : tone("text"), "semi");
    w.addSpacer(compact ? 3 : 5);
  },
  spacer() { w.addSpacer(); },
  foot(p) {
    const now = new Date();
    const time = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    w.addSpacer(2);
    text(w, p.text.replace("{time}", time), 9, tone("muted"));
  },
};

const req = new Request(API);
req.headers = { "X-Widget-Key": KEY };
let d;
try { d = await req.loadJSON(); } catch (e) { d = { error: "Can't reach Glacier right now." }; }

if (d.error || !d.view) {
  parts.head({ left: "GLACIER", right: "" });
  text(w, d.error || "Update the script from Glacier → Profile → Widget.", 12, tone("bad"), "semi");
} else {
  for (const p of d.view[family] || d.view.medium) (parts[p.t] || (() => {}))(p);
}
w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
if (config.runsInWidget) Script.setWidget(w); else await w.presentLarge();
Script.complete();
`;

export default function PhoneWidget() {
  const [state, setState] = useState(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => { widgetAPI.status().then(setState).catch(e => setNote(e.message)); }, []);

  const script = key ? SCRIPT.replace("__KEY__", key).replace("__API__", WIDGET_URL).replace("__APP__", window.location.origin) : "";

  async function make() {
    if (state?.active && !window.confirm("Make a new key? The widget using the old one stops working until you paste the new script.")) return;
    setBusy(true); setNote("");
    try { const r = await widgetAPI.create(); setKey(r.key); setState({ active: true }); }
    catch (e) { setNote(e.message || "Couldn't make a key."); }
    finally { setBusy(false); }
  }
  async function off() {
    if (!window.confirm("Turn the widget off? It will stop showing your numbers.")) return;
    setBusy(true);
    try { await widgetAPI.remove(); setKey(""); setState({ active: false }); setNote("Turned off."); }
    catch (e) { setNote(e.message); }
    finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(script); setNote("Copied. Paste it into Scriptable."); }
    catch { setNote("Couldn't copy: select the text below and copy it."); }
  }

  return (
    <div className="card">
      <div className="card-title" style={{ marginBottom: 8 }}>Phone widget</div>
      <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.6, marginBottom: 14 }}>
        Your balance now, the next payday, the next bills and this month's spending on your iPhone's home screen.
        It uses a private key that can only read these numbers; it can't change anything or open the rest of Glacier.
        {state?.active && <> A widget key is <strong style={{ color: "var(--pos-text)" }}>on</strong>
          {state.last_used ? `, last used ${new Date(state.last_used).toLocaleString()}` : ", not used yet"}.</>}
      </div>

      {!key && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn-primary" onClick={make} disabled={busy} style={{ padding: "10px 20px" }}>
            {state?.active ? "Make a new key and script" : "Set up the widget"}
          </button>
          {state?.active && <button className="btn-secondary" onClick={off} disabled={busy} style={{ padding: "10px 16px" }}>Turn off</button>}
        </div>
      )}

      {key && (
        <>
          <ol style={{ fontSize: 13, lineHeight: 1.7, paddingLeft: 20, margin: "0 0 12px" }}>
            <li>Install <strong>Scriptable</strong> from the App Store (free).</li>
            <li>Copy the script below. This is the only time the key is shown.</li>
            <li>In Scriptable, tap <strong>+</strong>, paste, and name it <em>Glacier</em>.</li>
            <li>On the home screen, hold → <strong>Edit</strong> → <strong>Add Widget</strong> → Scriptable → any size (large shows the most).</li>
            <li>Hold the new widget → <strong>Edit Widget</strong> → Script: <em>Glacier</em>.</li>
          </ol>
          <button className="btn-primary" onClick={copy} style={{ padding: "10px 20px", marginBottom: 10 }}>Copy script</button>
          <textarea readOnly value={script} onFocus={e => e.target.select()}
            style={{ width: "100%", height: 160, fontFamily: "ui-monospace, monospace", fontSize: 11, boxSizing: "border-box" }} />
          <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 6 }}>
            Keep the script private: anyone with it can see these numbers. Lost your phone? Make a new key here and the old one stops working.
          </div>
        </>
      )}
      {note && <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 10 }}>{note}</div>}
    </div>
  );
}
