import { useState } from "react";
import { accountsAPI } from "../utils/api";

// Type in what the bank app shows now: Cash flow, Available now and every
// "balance after" start from it (less what's ticked after it). On Upcoming and the payday plan.
export default function UpdateBalance({ data, onSaved, open, setOpen }) {
  const main = data.bank_account;
  const banks = data.bank_accounts || [];
  const [picked, setPick] = useState("");
  const pick = picked || main?.id || banks.find(b => b.kind === "chequing")?.id || banks[0]?.id || "";
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function save() {
    const v = parseFloat(value);
    if (!value.trim() || Number.isNaN(v)) { setErr("Enter the balance your bank app shows."); return; }
    setBusy(true); setErr("");
    try {
      // No account yet: the first balance typed in makes one.
      if (pick) await accountsAPI.update(pick, { current_balance: v.toFixed(2) });
      else await accountsAPI.firstBalance(v.toFixed(2));
      setOpen(false); setValue("");
      onSaved();
    } catch (e) { setErr(e.message || "Couldn't save."); } finally { setBusy(false); }
  }

  if (!open) {
    return (
      <button className="btn-secondary" onClick={() => setOpen(true)}
        style={{ marginTop: 8, padding: "6px 12px", fontSize: 12, width: "100%" }}>
        {main ? "Update balance" : "Add balance from bank app"}
      </button>
    );
  }
  const field = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 10px",
                  fontSize: 14, color: "var(--text)", fontFamily: "inherit", width: "100%", boxSizing: "border-box" };
  return (
    <div style={{ marginTop: 8 }}>
      {banks.length > 1 && (
        <select value={pick} onChange={e => setPick(Number(e.target.value))} style={{ ...field, marginBottom: 6 }}
          aria-label="Bank account">
          {banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      )}
      <div style={{ display: "flex", gap: 6 }}>
        <button type="button" className={value.startsWith("-") ? "btn-primary" : "btn-secondary"}
          aria-label={value.startsWith("-") ? "Overdrawn: make it a plus number" : "Overdrawn: make it a minus number"}
          onClick={() => setValue(b => b.startsWith("-") ? b.slice(1) : `-${b}`)}
          style={{ padding: "0 12px", fontSize: 16, fontWeight: 800, minWidth: 40 }}>
          {value.startsWith("-") ? "−" : "+"}
        </button>
        <input type="text" inputMode="decimal" autoFocus value={value} placeholder="1250.40" aria-label="Balance now"
          onChange={e => { setValue(e.target.value.replace(/[^0-9.-]/g, "")); setErr(""); }}
          onKeyDown={e => e.key === "Enter" && save()} style={field} />
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
        <button className="btn-primary" disabled={busy} onClick={save} style={{ flex: 1, padding: "7px 12px", fontSize: 12 }}>
          {busy ? "Saving..." : "Save"}</button>
        <button className="btn-secondary" onClick={() => { setOpen(false); setErr(""); }}
          style={{ padding: "7px 12px", fontSize: 12 }}>Cancel</button>
      </div>
      {err && <div style={{ fontSize: 12, color: "var(--neg-text)", marginTop: 4 }}>{err}</div>}
    </div>
  );
}
