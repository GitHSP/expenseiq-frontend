import { useEffect, useRef } from "react";
import { authAPI } from "../utils/api";

const EVERY = 60 * 1000;          // at most once a minute

// Typing in a box or answering a pop-up: leave the screen alone until that's done.
export function isBusy(doc = document) {
  const el = doc.activeElement;
  return !!doc.querySelector(".modal-overlay") || (!!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

// Coming back to a tab that stayed open: something may have changed on the phone, so
// ask the server again. `refresh` runs only when the server answers (a laptop waking up
// may have no Wi-Fi yet), so the figures on screen are never replaced by nothing.
export function useFreshOnReturn(userId, refresh) {
  const run = useRef(refresh);
  run.current = refresh;
  useEffect(() => {
    if (!userId) return undefined;
    let last = Date.now(), asking = false, live = true, timer = null;
    const check = async () => {
      clearTimeout(timer);
      if (!live || asking || document.visibilityState !== "visible" || Date.now() - last < EVERY) return;
      if (isBusy()) { timer = setTimeout(check, 5000); return; }
      asking = true;
      try {
        const me = await authAPI.me();
        if (live && me?.id === userId) {
          if (isBusy()) timer = setTimeout(check, 5000);      // started typing meanwhile
          else { last = Date.now(); run.current(); }
        }
      } catch { /* offline: the next return, or the network coming back, tries again */ }
      finally { asking = false; }
    };
    const back = e => { if (e.persisted) check(); };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    window.addEventListener("pageshow", back);
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      window.removeEventListener("pageshow", back);
    };
  }, [userId]);
}
