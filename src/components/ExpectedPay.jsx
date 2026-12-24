import { useEffect, useState } from "react";
import { financialPlannerAPI } from "../utils/api";

// A month's pay that isn't in Glacier as income yet, from the hours typed in the
// Planner (backend pay_hours.still_expected). Shown apart from real income, never added to it.

export function useExpectedPay(month, refresh) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!month) return undefined;
    let live = true;
    financialPlannerAPI.getExpectedIncome(month).then(d => { if (live) setData(d); }).catch(() => { if (live) setData(null); });
    return () => { live = false; };
  }, [month, refresh]);
  const items = data?.month === month ? data?.items || [] : [];
  return { items, total: items.length ? parseFloat(data.total) || 0 : 0 };
}

export function expectedNote(p) {
  const day = p.date ? new Date(`${p.date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "This month";
  const from = p.from_hours ? `${parseFloat(p.hours)} hours${p.all_entered ? "" : ", usual pay for the other week"}` : "usual pay";
  return `${day} · ${from}${p.past ? " · not on a statement yet" : ""}`;
}
