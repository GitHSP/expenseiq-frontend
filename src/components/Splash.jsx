import { useEffect, useState } from "react";

// The loading screen while Glacier gets ready: the same look as the first
// paint in public/index.html (its CSS lives there), with real progress -
// signing in, then expenses, income and the Planner, each filling the bar.
// After a few seconds it says the server may be waking up, so it never
// looks stuck.
const STEPS = [
  { key: "auth",    label: "Signing you in…" },
  { key: "data",    label: "Loading your accounts…" },
  { key: "income",  label: "Loading your income…" },
  { key: "planner", label: "Getting your plan ready…" },
];

export default function Splash({ done = {} }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, []);
  const finished = STEPS.filter(s => done[s.key]).length;
  const next = STEPS.find(s => !done[s.key]);
  const pct = Math.round(12 + (finished / STEPS.length) * 88);
  const status = next ? (finished === STEPS.length - 1 ? "Almost there…" : next.label) : "Ready";
  return (
    <div className="boot" role="status" aria-live="polite" aria-label={`Loading Glacier: ${status}`}>
      <div className="boot-mark"><img src={`${process.env.PUBLIC_URL}/logo192.png`} alt="" /></div>
      <div className="boot-name">Glacier</div>
      <div className="boot-tag">Money manager</div>
      <div className="boot-track"><div className="boot-bar" style={{ width: `${pct}%` }} /></div>
      <div className="boot-status">{status}</div>
      {slow && next && (
        <div className="boot-slow">The server is waking up, this can take a few seconds.</div>
      )}
    </div>
  );
}
