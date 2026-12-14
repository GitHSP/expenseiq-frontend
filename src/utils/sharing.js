import { useEffect, useState } from "react";
import { accountsAPI } from "./api";
import { isSameMonth } from "./helpers";

// Roommates' shares of rent and bills (Accounts → Rules, "pays their share of my
// bills") aren't income: they lower what the user really spent. The Dashboard and
// Analytics → Spending both work out "your share" here, so their totals match.

export function useSharing(refreshKey) {
  const [sharing, setSharing] = useState({ matchers: [], billRules: 0, byMonth: {}, months: {}, transfers: [] });
  const [sharingKey, setSharingKey] = useState(0);        // bumped after picking which transfers are for bills
  useEffect(() => {
    let live = true;
    Promise.all([accountsAPI.rules().catch(() => ({ rules: [] })), accountsAPI.summary().catch(() => ({ months: [] }))])
      .then(([r, s]) => {
        if (!live) return;
        setSharing({
          matchers:  (r.rules || []).filter(x => x.treat_as === "shared").map(x => x.match.toLowerCase()),
          billRules: (r.rules || []).filter(x => x.treat_as === "bill").length,
          byMonth:   Object.fromEntries((s.months || []).map(m => [m.month, parseFloat(m.shared_by_others) || 0])),
          months:    Object.fromEntries((s.months || []).map(m => [m.month, m])),
          transfers: s.shared_transfers || [],
        });
      });
    return () => { live = false; };
  }, [refreshKey, sharingKey]);
  return [sharing, () => setSharingKey(k => k + 1)];
}

// Which roommate an income entry is from (the longest matching rule), or undefined.
export function sharedByOf(sharing) {
  return i => sharing.matchers.filter(m => `${i.title} ${i.notes || ""}`.toLowerCase().includes(m))
    .sort((a, b) => b.length - a.length)[0];
}

// One month: what roommates paid toward the bills (typed-in entries plus the
// statements'), whether the bills are already at "my share", and the user's own
// spending out of `gross`.
export function monthShare(sharing, incomes, month, year, gross) {
  const sharedBy = sharedByOf(sharing);
  const monthInc = incomes.filter(i => isSameMonth(i.date, month, year));
  const sharedInc = monthInc.filter(i => sharedBy(i));
  // Entries saved from statements are already in the statement figures; only typed-in ones are added.
  const typedShared = sharedInc.filter(i => !/^Imported from/.test(i.notes || ""));
  const ym = `${year}-${String(month + 1).padStart(2, "0")}`;
  const sharedTotal = typedShared.reduce((s, i) => s + (parseFloat(i.amount) || 0), 0) + (sharing.byMonth[ym] || 0);
  const atShare = !!sharing.months[ym]?.bills_at_share;
  return { ym, monthInc, typedShared, sharedTotal, atShare,
           own: atShare ? gross : Math.max(gross - sharedTotal, 0) };
}
