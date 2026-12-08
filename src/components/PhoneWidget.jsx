import { useEffect, useState } from "react";
import { WIDGET_URL, widgetAPI } from "../utils/api";

// Profile → Widget: a home-screen widget on the iPhone through the free
// Scriptable app. Glacier makes a private key that can only read the widget's
// numbers; the script below (with the key in it) is pasted into Scriptable.

const SCRIPT = `// Glacier home-screen widget (for the Scriptable app)
const KEY = "__KEY__";
const API = "__API__";
const APP = "__APP__";

const req = new Request(API);
req.headers = { "X-Widget-Key": KEY };
let d;
try { d = await req.loadJSON(); } catch (e) { d = { error: "Can't reach Glacier right now." }; }

const money = v => (Number(v) < 0 ? "-$" : "$") + Math.round(Math.abs(Number(v))).toLocaleString("en-CA");
const when = n => n === 0 ? "Today" : n === 1 ? "Tomorrow" : "In " + n + " days";
const size = config.widgetFamily || "medium";

const w = new ListWidget();
w.backgroundColor = new Color("#0f172a");
w.url = APP;
w.setPadding(14, 14, 14, 14);
function line(text, pts, color, bold) {
  const t = w.addText(text);
  t.font = bold ? Font.boldSystemFont(pts) : Font.systemFont(pts);
  t.textColor = new Color(color);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  return t;
}

if (d.error) {
  line("Glacier", 13, "#93c5fd", true);
  line(d.error, 12, "#fca5a5");
} else {
  line("GLACIER", 10, "#93c5fd", true);
  line(money(d.balance.now), size === "small" ? 24 : 28, "#ffffff", true);
  line("Balance now · lowest " + money(d.balance.lowest), 11, Number(d.balance.lowest) < 0 ? "#fca5a5" : "#94a3b8");
  w.addSpacer(6);
  if (d.payday) line((d.payday.days === 0 ? "Payday today" : "Payday " + when(d.payday.days).toLowerCase()) + " · " + money(d.payday.amount), 12, "#86efac", true);
  const bills = size === "small" ? d.bills.slice(0, 1) : d.bills.slice(0, size === "large" ? 3 : 2);
  for (const b of bills) line(when(b.days) + " · " + b.label + " " + money(b.amount), 11, "#e2e8f0");
  w.addSpacer();
  line("Spent " + money(d.spent.month) + " this month (" + money(d.spent.last_month_so_far) + " by now last month)", 10, "#94a3b8");
}
w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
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
            <li>On the home screen, hold → <strong>Edit</strong> → <strong>Add Widget</strong> → Scriptable → medium size.</li>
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
