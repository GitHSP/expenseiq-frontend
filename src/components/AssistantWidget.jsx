import { useState, useEffect } from "react";
import Assistant from "../pages/Assistant";
import { setChatUser } from "../utils/chatDb";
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
      >
        <Assistant onActionsTaken={onActionsTaken} onClose={() => setOpen(false)} wide={wide} onToggleWide={toggleWide} />
      </div>

      <button
        className={`assistant-fab${open ? " open" : ""}`}
        onClick={() => setOpen(o => !o)}
        aria-label={open ? "Close Aurora" : "Ask Aurora"}
        title="Ask Aurora"
      >
        <Icon name={open ? "x" : "chat"} size={open ? 22 : 26} />
      </button>
    </>
  );
}
