import { useState } from "react";
import { citizenAPI, financialPlannerAPI } from "../utils/api";
import { ShortfallOptions } from "./Shortfall";

// A vacation plan under Aurora's reply. The server builds it (backend
// financial_planner/vacation.py); this only lays it out.
// Status colours always come with a label (Covered / Short), never colour alone.

const GOOD = "#059669", WARN = "#d97706";
const NUM = { fontVariantNumeric: "tabular-nums" };
const SYMBOLS = { INR: "₹", USD: "US$", GBP: "£", EUR: "€", AED: "AED ", AUD: "A$", CAD: "$" };

const n = v => Number(v) || 0;
function cad(v, cents = false) {
  const x = n(v);
  return `${x < 0 ? "-" : ""}$${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
}
const local = (v, cur) => `${SYMBOLS[cur] ?? `${cur} `}${n(v).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
function day(iso) {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function Tag({ children, tone }) {
  const color = tone === "yours" ? GOOD : "var(--muted)";
  return (
    <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 0.4, textTransform: "uppercase", color,
                   border: `1px solid ${tone === "yours" ? GOOD : "var(--border)"}`, borderRadius: 999, padding: "1px 6px",
                   marginLeft: 6, verticalAlign: "1px", whiteSpace: "nowrap" }}>{children}</span>
  );
}

function Section({ title, children, aside }) {
  return (
    <section style={{ borderTop: "1px solid var(--border)", paddingTop: 12, marginTop: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8, gap: 8 }}>
        <h4 style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: "var(--muted)" }}>{title}</h4>
        {aside && <span style={{ fontSize: 11, color: "var(--muted)" }}>{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Row({ label, value, sub, strong, bar, color }) {
  return (
    <div style={{ padding: "5px 0" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13,
                    fontWeight: strong ? 700 : 500, color: "var(--text)" }}>
        <span style={{ minWidth: 0 }}>{label}</span>
        <span style={{ ...NUM, whiteSpace: "nowrap" }}>{value}</span>
      </div>
      {sub && <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 1 }}>{sub}</div>}
      {bar !== undefined && (
        <div style={{ height: 4, borderRadius: 4, background: "var(--border)", marginTop: 5, overflow: "hidden" }}>
          <div style={{ width: `${Math.max(2, Math.min(100, bar))}%`, height: "100%", borderRadius: 4, background: color }} />
        </div>
      )}
    </div>
  );
}

function Tile({ label, value, sub, tone }) {
  return (
    <div style={{ flex: "1 1 120px", minWidth: 0, padding: "10px 12px", borderRadius: 10, background: "var(--bg)",
                  border: "1px solid var(--border)" }}>
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", color: "var(--muted)" }}>{label}</div>
      <div style={{ fontSize: 19, fontWeight: 700, letterSpacing: -0.3, marginTop: 2, ...NUM,
                    color: tone === "warn" ? WARN : tone === "good" ? GOOD : "var(--text)" }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 1 }}>{sub}</div>}
    </div>
  );
}

// "Book this trip": saves it in the Citizenship record; from then on the cash flow,
// safe to spend and reminders stop income for the days away (backend away.py).
function BookTrip({ p }) {
  const [id, setId] = useState(p.booked || null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [check, setCheck] = useState(null);       // the cash flow with this trip, before booking
  const trip = { left: p.start, returned: p.end, destination: p.destination.replace(/^the /, "") };
  const tryIt = async () => {
    setBusy(true); setError("");
    try {
      const r = await financialPlannerAPI.getShortfall(trip);
      if (r.short) { setCheck(r); setBusy(false); return; }
    } catch { /* the check is a help: book anyway if it can't run */ }
    await book();
  };
  const book = async () => {
    setBusy(true); setError(""); setCheck(null);
    try {
      const r = await citizenAPI.add("trips", { left: p.start, returned: p.end, destination: p.destination.replace(/^the /, ""),
                                                 reason: "vacation", notes: "Booked from Aurora's trip plan" });
      const t = (r.trips || []).find(x => x.left === p.start && x.returned === p.end);
      setId(t ? t.id : true);
    } catch (e) { setError(e.message || "Couldn't book it."); }
    setBusy(false);
  };
  const undo = async () => {
    if (id === true) return;
    setBusy(true); setError("");
    try { await citizenAPI.remove("trips", id); setId(null); } catch (e) { setError(e.message || "Couldn't undo it."); }
    setBusy(false);
  };
  return (
    <div style={{ marginTop: 14, padding: "10px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--subtle)" }}>
      {id ? (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ fontSize: 12, color: "var(--text)", lineHeight: 1.5 }}>
            <b style={{ color: GOOD }}>Booked.</b> Your cash flow and safe to spend now leave out income for these days
            (tips stop; pay is cut for the days away). It's in your Citizenship record too.
          </div>
          {id !== true && <button className="btn-secondary" onClick={undo} disabled={busy} style={{ padding: "5px 12px", fontSize: 12 }}>Undo</button>}
        </div>
      ) : (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>
            Going ahead? Booking it stops your income for these days in the cash flow and adds it to your Citizenship record.
          </div>
          {!check && (
            <button className="btn-primary" onClick={tryIt} disabled={busy} style={{ padding: "6px 14px", fontSize: 12 }}>
              {busy ? "Checking…" : "Book this trip"}
            </button>
          )}
        </div>
      )}
      {!id && check && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: check.short ? "var(--warn-text)" : "var(--pos-text)", marginBottom: 4 }}>
            {check.short
              ? `With this trip you could run short on ${new Date(`${check.short.date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}.`
              : "Covered now: your balance stays above zero with this trip."}
          </div>
          <ShortfallOptions data={check} onChange={async () => { try { setCheck(await financialPlannerAPI.getShortfall(trip)); } catch {} }} />
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button className="btn-primary" onClick={book} disabled={busy} style={{ padding: "6px 14px", fontSize: 12 }}>
              {busy ? "Booking…" : check.short ? "Book anyway" : "Book this trip"}
            </button>
            <button className="btn-secondary" onClick={() => setCheck(null)} disabled={busy} style={{ padding: "6px 14px", fontSize: 12 }}>Not now</button>
          </div>
        </div>
      )}
      {error && <div style={{ fontSize: 12, color: "var(--neg-text)", marginTop: 6 }}>{error}</div>}
    </div>
  );
}

export default function VacationPlan({ plan: p }) {
  if (!p?.ok) return null;
  const dark = typeof document !== "undefined" && document.body.classList.contains("dark");
  const blue = dark ? "#3b8eff" : "#0070f3";
  const t = p.tickets, s = p.spending, h = p.home, f = p.funding, c = p.citizenship, back = p.back, sd = p.suggested_days;
  const total = n(p.trip_total);
  const short = f ? n(f.short) : 0;
  const people = `${p.travellers} ${p.travellers === 1 ? "traveller" : "travellers"}`;
  const year = p.end.slice(0, 4);
  const pct = v => (total ? (n(v) / total) * 100 : 0);

  return (
    <article className="aurora-chart" aria-label={`Trip plan: ${p.destination}`}
      style={{ margin: "12px 0 4px", padding: 16, border: "1px solid var(--border)", borderRadius: 14,
               background: "var(--card)", boxShadow: "0 1px 3px var(--shadow)", minWidth: 0 }}>

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: "var(--muted)" }}>Trip plan</div>
          <div style={{ fontSize: 17, fontWeight: 700, color: "var(--text)", marginTop: 2 }}>
            {p.destination[0].toUpperCase() + p.destination.slice(1)}
          </div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 1 }}>
            {day(p.start)} – {day(p.end)}, {year} · {p.days} days · {people}{p.peak ? " · busy season" : ""}{p.pay?.unpaid ? " · unpaid time off" : ""}
          </div>
        </div>
        {f && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap",
                         color: short ? WARN : GOOD, padding: "4px 10px", borderRadius: 999,
                         background: `color-mix(in srgb, ${short ? WARN : GOOD} 12%, transparent)` }}>
            <span aria-hidden style={{ width: 7, height: 7, borderRadius: 7, background: short ? WARN : GOOD }} />
            {short ? `Short ${cad(short)}` : "Covered"}
          </span>
        )}
      </div>

      {/* Trip length: suggested, or what the fund covers */}
      {(sd || (f && f.fits_days !== undefined && f.fits_days !== null)) && (
        <div style={{ marginTop: 12, padding: "8px 12px", borderRadius: 10, fontSize: 12, lineHeight: 1.45, color: "var(--text)",
                      background: `color-mix(in srgb, ${blue} 8%, transparent)`, border: `1px solid color-mix(in srgb, ${blue} 25%, transparent)` }}>
          <b>Trip length. </b>
          {sd && <>You didn't give a return date, so this plans {sd.days} days ({sd.why}). </>}
          {f && f.fits_days >= 5 && <>What the fund will hold by {day(p.start)} covers about <b>{f.fits_days} days</b>. </>}
          {f && f.fits_days !== undefined && f.fits_days !== null && f.fits_days < 5 && !sd && <>By {day(p.start)} the fund won't cover the tickets and a short stay yet. </>}
          {f && f.covered_on && <>Leaving on <b>{day(f.covered_on)}</b> or later, it covers the full {p.days} days.</>}
        </div>
      )}

      {/* Key figures */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
        <Tile label="Trip cost" value={cad(total)} sub={t.source === "estimate" || s.source === "estimate" ? "includes estimates" : "your figures"} />
        {f && <Tile label={`Fund by ${day(p.start)}`} value={cad(f.at_leave)} sub={`now ${cad(f.now)}`} />}
        {f && (short
          ? <Tile label="Save per paycheque" value={f.per_paycheque ? cad(f.per_paycheque) : cad(short)} tone="warn"
              sub={f.per_paycheque ? `${f.paycheques} paycheques before you leave` : "needed before you leave"} />
          : <Tile label="Left after trip" value={cad(f.after_trip)} tone="good"
              sub={f.after_percent !== null ? `${f.after_percent}% of the ${cad(f.target)} target` : null} />)}
      </div>

      {/* Costs */}
      <Section title="Trip cost">
        <Row label={<>Return tickets{t.source === "estimate" ? <Tag>Estimate</Tag> : <Tag tone="yours">Your quote</Tag>}</>}
          value={cad(t.total)} bar={pct(t.total)} color={blue}
          sub={p.travellers > 1 ? `${cad(t.per_person)} per person` : t.source === "estimate" ? `Usually ${cad(t.range[0])}–${cad(t.range[1])}` : null} />
        <Row label={<>Spending in {p.destination.replace(/^the /, "")}{s.source === "estimate" ? <Tag>Estimate</Tag> : <Tag tone="yours">Your budget</Tag>}</>}
          value={cad(s.cad)} bar={pct(s.cad)} color={blue}
          sub={`${local(s.daily, s.currency)} a day × ${p.days} days${s.currency !== "CAD" ? ` = ${local(s.total_local, s.currency)}` : ""}`} />
        <Row label="Extras (10%)" value={cad(p.extras)} bar={pct(p.extras)} color={blue} sub="Gifts, local transfers, surprises" />
        {(p.extra_costs || []).map((x, i) => (
          <Row key={i} label={<>{x.label}<Tag tone="yours">Added by you</Tag></>} value={cad(x.amount)} bar={pct(x.amount)} color={blue} />
        ))}
        <div style={{ borderTop: "1px dashed var(--border)", marginTop: 4 }}>
          <Row label="Total" value={cad(total)} strong />
        </div>
      </Section>

      {/* Back home */}
      <Section title="In Canada while you're away" aside={h.bills.length ? `${h.bills.length} bill${h.bills.length === 1 ? "" : "s"}` : null}>
        {h.bills.length ? (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, ...NUM }}>
            <tbody>
              {h.bills.map((b, i) => (
                <tr key={i}>
                  <td style={{ padding: "4px 10px 4px 0", color: "var(--muted)", whiteSpace: "nowrap", width: 52 }}>{day(b.date)}</td>
                  <td style={{ padding: "4px 8px 4px 0", color: "var(--text)" }}>{b.label}</td>
                  <td style={{ padding: "4px 0", textAlign: "right", color: "var(--text)", whiteSpace: "nowrap" }}>
                    {b.was && <span style={{ color: "var(--muted)", textDecoration: "line-through", marginRight: 6, fontWeight: 400 }}>{cad(b.was, true)}</span>}
                    {cad(b.amount, true)}
                  </td>
                </tr>
              ))}
              <tr>
                <td colSpan={2} style={{ padding: "6px 0 2px", fontWeight: 700, color: "var(--text)", borderTop: "1px solid var(--border)" }}>Bills</td>
                <td style={{ padding: "6px 0 2px", textAlign: "right", fontWeight: 700, color: "var(--text)", borderTop: "1px solid var(--border)" }}>{cad(h.bills_total, true)}</td>
              </tr>
              {h.to_fund?.length > 0 && (
                <tr>
                  <td colSpan={2} style={{ padding: "2px 0", color: "var(--muted)" }}>
                    To your emergency fund ({[...new Set(h.to_fund.map(b => b.label))].join(", ")})
                  </td>
                  <td style={{ padding: "2px 0", textAlign: "right", color: "var(--muted)" }}>{cad(h.to_fund_total, true)}</td>
                </tr>
              )}
              {h.paycheques.length > 0 && (
                <tr>
                  <td colSpan={2} style={{ padding: "2px 0", color: "var(--muted)" }}>Paycheques ({h.paycheques.length}){p.pay?.unpaid ? ", cut for unpaid days" : ", if your time off is paid"}</td>
                  <td style={{ padding: "2px 0", textAlign: "right", color: "var(--muted)" }}>{cad(h.pay_total, true)}</td>
                </tr>
              )}
            </tbody>
          </table>
        ) : <div style={{ fontSize: 13, color: "var(--text)" }}>No bills fall due while you're away.</div>}
        {n(h.short) > 0 ? (
          <div style={{ marginTop: 8, fontSize: 12, fontWeight: 600, color: WARN }}>
            Keep {cad(h.short)} in chequing before you leave to cover these.
          </div>
        ) : h.bills.length > 0 && (
          <div style={{ marginTop: 8, fontSize: 12, fontWeight: 600, color: GOOD }}>Covered by your paycheques.</div>
        )}
        {h.left_out_by_you?.length > 0 && (
          <div style={{ marginTop: 4, fontSize: 11, color: "var(--muted)" }}>
            Left out as you asked (this plan only): {[...new Set(h.left_out_by_you.map(b => b.label))].join(", ")}.
          </div>
        )}
        {h.no_income?.length > 0 && (
          <div style={{ marginTop: 4, fontSize: 11, color: "var(--muted)" }}>
            Not counted while you're away: {[...new Set(h.no_income.map(r => r.label))].join(", ")} ({cad(h.no_income_total)}), since you won't be working.
          </div>
        )}
        {h.changed?.length > 0 && (
          <div style={{ marginTop: 4, fontSize: 11, color: "var(--muted)" }}>
            Changed as you asked (this plan only, your Planner isn't changed): {h.changed.map(c => `${c.name} → ${c.to === "minimum" ? "minimum" : cad(c.to)}`).join(", ")}.
          </div>
        )}
        {h.left_out?.length > 0 && (
          <div style={{ marginTop: 4, fontSize: 11, color: "var(--muted)" }}>
            Not counted: {[...new Set(h.left_out.map(b => b.label))].join(", ")} (day-to-day spending you won't have while away).
          </div>
        )}
      </Section>

      {/* Funding */}
      {f && (
        <Section title="Paying for it" aside="Emergency fund accounts">
          <Row label={`In the fund by ${day(p.start)}`} value={cad(f.at_leave)}
            bar={total ? (n(f.at_leave) / total) * 100 : 0} color={short ? WARN : GOOD}
            sub={short ? `${Math.round((n(f.at_leave) / total) * 100)}% of the trip cost` : "Covers the full trip cost"} />
          {short > 0 && (
            <Row label="Still needed" value={cad(short)}
              sub={f.per_paycheque ? `About ${cad(f.per_paycheque)} more from each of your ${f.paycheques} paycheques` : null} />
          )}
          {!short && <Row label="Left in the fund after the trip" value={cad(f.after_trip)}
            sub={f.after_percent !== null ? `${f.after_percent}% of the ${cad(f.target)} target` : null} />}
          {p.pay?.unpaid && n(p.pay.lost) > 0 && (
            <Row label="Pay you'll miss (unpaid time off)" value={`-${cad(p.pay.lost)}`}
              sub="Taken off the paycheques that pay for your days away, including the first one back" />
          )}
          {n(p.ready_total) > total && (
            <Row label="All in to have ready" value={cad(p.ready_total)} strong
              sub="The trip, plus what your paycheques don't cover while you're away and in your first two weeks back" />
          )}
          {t.source === "estimate" && !f.book_now && (
            <Row label={`If you book around ${day(f.book_by)}`} value={cad(f.at_booking)} sub="In the fund then, for the tickets" />
          )}
        </Section>
      )}

      {/* When you're back */}
      {back && (
        <Section title="When you're back" aside={`${day(p.end)} – ${day(back.until)}`}>
          {f && f.at_return !== undefined && (
            <Row label={`Emergency fund on ${day(p.end)}`} value={cad(f.at_return)}
              sub={n(f.at_return) < 0 ? "The trip costs more than the fund will hold" :
                   f.at_return_percent !== null ? `${f.at_return_percent}% of the ${cad(f.target)} target, after the trip and the deposits while you're away` : null}
              bar={f.at_return_percent !== null ? Math.max(0, f.at_return_percent) : undefined}
              color={n(f.at_return) < 0 ? WARN : GOOD} />
          )}
          <Row label="Bills in the first two weeks" value={cad(back.bills_total)}
            sub={back.bills.length ? back.bills.slice(0, 4).map(b => `${b.label} ${day(b.date)}`).join(" · ") + (back.bills.length > 4 ? ` · +${back.bills.length - 4} more` : "") : "None due"} />
          {back.to_fund?.length > 0 && (
            <Row label="To your emergency fund" value={cad(back.to_fund_total)}
              sub={[...new Set(back.to_fund.map(b => b.label))].join(" · ")} />
          )}
          <Row label="Paycheques then" value={cad(back.pay_total)} sub={back.paycheques.length ? [...new Set(back.paycheques.map(x => day(x.date)))].join(" · ") : "None in those two weeks"} />
          <div style={{ marginTop: 4, fontSize: 12, fontWeight: 600, color: n(back.short) > 0 ? WARN : GOOD }}>
            {n(back.short) > 0 ? `Keep ${cad(back.short)} in chequing for your first two weeks back.` : "Your paycheques cover your first two weeks back."}
          </div>
        </Section>
      )}

      {/* Citizenship */}
      {c && (
        <Section title="Citizenship">
          <div style={{ fontSize: 13, color: "var(--text)", lineHeight: 1.5 }}>
            {c.away_days} days outside Canada.{" "}
            {c.before && c.before === c.after && "Your earliest application date doesn't change."}
            {c.before && c.before !== c.after && <>Your earliest application date moves from <b>{day(c.before)}, {c.before.slice(0, 4)}</b> to <b>{c.after ? `${day(c.after)}, ${c.after.slice(0, 4)}` : "beyond 6 years"}</b>.</>}
            {!p.booked && <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>Book the trip below to add it to your Citizenship record.</div>}
          </div>
        </Section>
      )}

      {/* Recommendations */}
      {p.suggestions?.length > 0 && (
        <Section title="Recommendations">
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.5, color: "var(--text)" }}>
            {p.suggestions.map((x, i) => <li key={i} style={{ marginBottom: 4 }}>{x}</li>)}
          </ol>
        </Section>
      )}

      <BookTrip p={p} />

      <div style={{ marginTop: 12, fontSize: 11, color: "var(--muted)", lineHeight: 1.4 }}>
        Fares and daily costs marked Estimate are typical figures, not live prices. General information, not financial advice.
      </div>
    </article>
  );
}
