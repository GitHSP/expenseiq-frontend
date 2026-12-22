import { useState, useEffect, useRef } from "react";
import Assistant from "../pages/Assistant";
import { setChatUser } from "../utils/chatDb";
import AuroraLogo from "./AuroraLogo";
import Icon from "./Icon";

// Floating chat button (bottom-right) that opens the assistant in a panel
// over any page. The panel stays mounted while hidden so an in-flight
// reply and the scroll position survive closing and reopening it.
export default function AssistantWidget({ onActionsTaken, userId }) {
  setChatUser(userId);          // before the chat loads: each account has its own history
  const [open, setOpen] = useState(false);
  // Wide: the panel takes most of the screen, so big tables fit. Remembered on this device.
  const [wide, setWide] = useState(() => { try { return localStorage.getItem("glacier_aurora_wide") === "1"; } catch { return false; } });
  function toggleWide() {
    setWide(w => { try { localStorage.setItem("glacier_aurora_wide", w ? "0" : "1"); } catch {} return !w; });
  }

  // Desktop: the panel widens by itself to fit the widest table in the chat (up to the
  // screen), and goes back to its normal width when the chat has no tables. Phones are
  // full screen already, so tables scroll sideways there.
  const panel = useRef(null);
  const [fitWidth, setFitWidth] = useState(null);
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (window.innerWidth <= 768) { setFitWidth(null); return; }
        const wraps = [...el.querySelectorAll(".aurora-table")].map(t => t.parentElement);
        if (!wraps.length) { setFitWidth(null); return; }
        const over = Math.max(0, ...wraps.map(w => w.scrollWidth - w.clientWidth));
        if (over <= 1) return;                                   // everything fits
        const max = window.innerWidth - 48;
        setFitWidth(Math.min(max, Math.ceil(el.getBoundingClientRect().width + over / 0.92 + 16)));
      });
    };
    const watch = new MutationObserver(measure);
    watch.observe(el, { childList: true, subtree: true, characterData: true });
    window.addEventListener("resize", measure);
    measure();
    return () => { watch.disconnect(); window.removeEventListener("resize", measure); cancelAnimationFrame(frame); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div
        className={`assistant-panel${open ? " open" : ""}${wide ? " wide" : ""}`}
        role="dialog"
        aria-label="Aurora assistant"
        aria-hidden={!open}
        ref={panel}
        style={fitWidth && !wide ? { "--aurora-fit": `${fitWidth}px` } : undefined}
      >
        <Assistant onActionsTaken={onActionsTaken} onClose={() => setOpen(false)} wide={wide} onToggleWide={toggleWide} />
      </div>

      <button
        className={`assistant-fab${open ? " open" : ""}`}
        onClick={() => setOpen(o => !o)}
        aria-label={open ? "Close Aurora" : "Ask Aurora"}
        title="Ask Aurora"
        style={open ? undefined : { padding: 0, overflow: "hidden", background: "#070b1f" }}
      >
        {open ? <Icon name="x" size={22} /> : <AuroraLogo size={56} title="Ask Aurora" />}
      </button>
    </>
  );
}
