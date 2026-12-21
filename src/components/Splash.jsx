import { useEffect } from "react";

// The loading screen while Glacier gets ready. It lives in public/index.html
// (#boot, with its CSS) from the very first paint; this component only
// updates it - progress, status, the "server is waking up" note - and fades it
// out when it unmounts. The screen is never replaced, so it never blinks.
//
// Progress is real: signing in, then expenses, income and the Planner each
// fill a part of the bar, and the bar creeps forward inside a part so it
// never looks stuck.
const STEPS = [
  { key: "auth",    label: "Signing you in…" },
  { key: "data",    label: "Loading your accounts…" },
  { key: "income",  label: "Loading your income…" },
  { key: "planner", label: "Getting your plan ready…" },
];
const START = 8;                         // % shown before anything is done
const SLOW_AFTER = 6000;

let hideTimer = null;
let shownAt = 0;

const el = id => document.getElementById(id);

function show() {
  const boot = el("boot");
  if (!boot) return;
  clearTimeout(hideTimer);
  boot.classList.remove("boot-out");
  if (!shownAt) shownAt = Date.now();
}

function hide() {
  const boot = el("boot");
  if (!boot) return;
  clearTimeout(hideTimer);
  // Let the bar reach the end before fading (a frame later, so the fill shows).
  const bar = el("boot-bar");
  if (bar) bar.style.width = "100%";
  const pct = el("boot-pct");
  if (pct && pct.textContent) pct.textContent = "100%";
  hideTimer = setTimeout(() => {
    boot.classList.add("boot-out");
    shownAt = 0;
    const slow = el("boot-slow");
    if (slow) slow.hidden = true;
  }, 180);
}

export default function Splash({ done = {} }) {
  const finished = STEPS.filter(s => done[s.key]).length;

  useEffect(() => {
    show();
    return hide;
  }, []);

  // The status, the bar and the creep inside the current step.
  useEffect(() => {
    const next = STEPS.find(s => !done[s.key]);
    const status = !next ? "Ready" : finished === STEPS.length - 1 ? "Almost there…" : next.label;
    const per = (100 - START) / STEPS.length;
    const from = START + finished * per;
    let creep = 0;
    const paint = () => {
      const value = Math.min(99, Math.round(from + creep));
      const bar = el("boot-bar");
      if (bar) bar.style.width = `${value}%`;
      const pct = el("boot-pct");
      if (pct) pct.textContent = `${value}%`;
    };
    const s = el("boot-status");
    if (s) s.textContent = status;
    paint();
    // Ease toward 85% of this step's share, slower and slower, never past it.
    const t = setInterval(() => { creep += (per * 0.85 - creep) * 0.12; paint(); }, 350);
    return () => clearInterval(t);
  }, [finished]);              // eslint-disable-line react-hooks/exhaustive-deps

  // A slow start (a free server waking up): say so, so it doesn't look stuck.
  useEffect(() => {
    const wait = Math.max(0, SLOW_AFTER - (Date.now() - (shownAt || Date.now())));
    const t = setTimeout(() => { const n = el("boot-slow"); if (n) n.hidden = false; }, wait);
    return () => clearTimeout(t);
  }, []);

  return null;
}
