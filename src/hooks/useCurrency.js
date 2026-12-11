// ─────────────────────────────────────────────
// useCurrency — manages exchange rates
// and default currency for the whole app
// ─────────────────────────────────────────────

import { useState, useEffect, useCallback } from "react";

export const SUPPORTED_CURRENCIES = [
  { code: "CAD", name: "Canadian Dollar",  symbol: "CA$", country: "ca" },
  { code: "USD", name: "US Dollar",        symbol: "$",   country: "us" },
  { code: "GBP", name: "British Pound",    symbol: "£",   country: "gb" },
  { code: "EUR", name: "Euro",             symbol: "€",   country: "eu" },
  { code: "AUD", name: "Australian Dollar",symbol: "A$",  country: "au" },
  { code: "INR", name: "Indian Rupee",     symbol: "₹",   country: "in" },
  { code: "AED", name: "UAE Dirham",       symbol: "د.إ", country: "ae" },
];

// ── Exchange rate API key (set REACT_APP_EXCHANGE_API_KEY in your .env) ──
const API_KEY  = process.env.REACT_APP_EXCHANGE_API_KEY || "";
const BASE_URL = `https://v6.exchangerate-api.com/v6/${API_KEY}`;

export function useCurrency() {
  // Default currency is CAD
  const [currency,     setCurrency]     = useState(() => localStorage.getItem("expenseiq_currency") || "CAD");
  const [rates,        setRates]        = useState({});
  const [lastUpdated,  setLastUpdated]  = useState(null);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState(null);

  // The rates saved on the server (the same ones the Planner, Aurora and the
  // emergency fund use): the fallback when the rate sites can't be reached.
  const serverRates = async () => {
    try {
      const { financialPlannerAPI } = await import("../utils/api");
      const data = await financialPlannerAPI.getRates();
      return data && data.rates && Object.keys(data.rates).length > 1 ? data.rates : null;
    } catch { return null; }
  };

  // ── Fetch live rates from API ──
  const fetchRates = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Check if we have cached rates less than 1 hour old
      const cached    = localStorage.getItem("expenseiq_rates");
      const cachedTime = localStorage.getItem("expenseiq_rates_time");

      if (cached && cachedTime) {
        const age = Date.now() - parseInt(cachedTime);
        if (age < 60 * 60 * 1000) { // less than 1 hour old
          setRates(JSON.parse(cached));
          setLastUpdated(new Date(parseInt(cachedTime)));
          setLoading(false);
          return;
        }
      }

      // Fetch fresh rates with CAD as base: the keyed API first, then a
      // free no-key source (open.er-api.com) if the key is missing or rejected.
      let fresh = null;
      if (API_KEY) {
        try {
          const data = await (await fetch(`${BASE_URL}/latest/CAD`)).json();
          if (data.result === "success") fresh = data.conversion_rates;
        } catch { /* try the backup */ }
      }
      if (!fresh) {
        try {
          const data = await (await fetch("https://open.er-api.com/v6/latest/CAD")).json();
          if (data.result === "success") fresh = data.rates;
        } catch { /* fall back to the server's */ }
      }
      if (!fresh) fresh = await serverRates();

      if (fresh) {
        setRates(fresh);
        setLastUpdated(new Date());
        // Cache rates to avoid hitting API limit
        localStorage.setItem("expenseiq_rates",      JSON.stringify(fresh));
        localStorage.setItem("expenseiq_rates_time", Date.now().toString());
      } else {
        setError("Failed to fetch rates");
      }
    } catch (err) {
      setError("Network error — using cached rates");
      // Try to use cached rates even if expired
      const cached = localStorage.getItem("expenseiq_rates");
      if (cached) setRates(JSON.parse(cached));
      else {
        const saved = await serverRates();
        if (saved) setRates(saved);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Load rates on startup ──
  useEffect(() => {
    fetchRates();
  }, [fetchRates]);

  // ── Save currency preference ──
  useEffect(() => {
    localStorage.setItem("expenseiq_currency", currency);
  }, [currency]);

  // ── Convert amount from CAD (base) to selected currency ──
  function convert(amountInCAD) {
    if (!amountInCAD || isNaN(amountInCAD)) return 0;
    if (currency === "CAD") return amountInCAD;
    const rate = rates[currency];
    if (!rate) return amountInCAD;
    return amountInCAD * rate;
  }

  // ── Convert amount from any currency to CAD (for storage) ──
  function toCAD(amount, fromCurrency) {
    if (fromCurrency === "CAD") return amount;
    const rate = rates[fromCurrency];
    if (!rate) return amount;
    return amount / rate;
  }

  // ── Format amount in selected currency ──
  // `item` (optional): an entry with original_amount/original_currency —
  // if it was typed in the currency being shown, show exactly that.
  function formatAmount(amountInCAD, item) {
    if (item && item.original_currency && item.original_currency === currency
        && item.original_amount !== null && item.original_amount !== undefined) {
      const v = parseFloat(item.original_amount);
      return new Intl.NumberFormat("en-US", {
        style: "currency", currency, minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2,
      }).format(v);
    }
    // Without a rate, show CAD rather than CAD numbers with another symbol.
    const shown = currency === "CAD" || rates[currency] ? currency : "CAD";
    const converted = shown === "CAD" ? (parseFloat(amountInCAD) || 0) : convert(amountInCAD);
    // Amounts are stored in CAD to the cent, so currencies with many units
    // per dollar (INR ~68) can't hit an exact rupee/paisa after converting
    // (₹7,000 -> CA$103.29 -> ₹7,000.25). Show those as whole units.
    const whole = shown !== "CAD" && rates[shown] >= 10;
    return new Intl.NumberFormat("en-US", {
      style:    "currency",
      currency: shown,
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    }).format(converted);
  }

  // ── Get exchange rate between CAD and a currency ──
  function getRate(toCurrency) {
    if (toCurrency === "CAD") return 1;
    return rates[toCurrency] || null;
  }

  // ── Get time since last update ──
  function getLastUpdatedText() {
    if (!lastUpdated) return "Never";
    const diff = Math.floor((Date.now() - lastUpdated.getTime()) / 1000);
    if (diff < 60)   return `${diff} seconds ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)} minutes ago`;
    return `${Math.floor(diff / 3600)} hours ago`;
  }

  return {
    currency,
    setCurrency,
    rates,
    loading,
    error,
    lastUpdated,
    convert,
    toCAD,
    formatAmount,
    getRate,
    getLastUpdatedText,
    refresh: fetchRates,
  };
}