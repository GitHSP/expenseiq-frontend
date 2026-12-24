import { useState, useEffect, useCallback, useRef } from "react";
import { incomeAPI } from "../utils/api";

export const INCOME_CATEGORIES = [
  { name: "Salary",     icon: "briefcase"  , color: "#059669" },
  { name: "Freelance",  icon: "laptop"     , color: "#0070f3" },
  { name: "Investment", icon: "trending-up", color: "#7c3aed" },
  { name: "Business",   icon: "building"   , color: "#d97706" },
  { name: "Rental",     icon: "house"      , color: "#db2777" },
  { name: "Gift",       icon: "gift"       , color: "#e11d48" },
  { name: "Refund",     icon: "undo"       , color: "#0891b2" },
  { name: "Other",      icon: "lightbulb"  , color: "#6b7280" },
];

export function useIncome(userId) {
  const [incomes, setIncomes] = useState([]);
  const [loaded,  setLoaded]  = useState(false);
  // Which user the data was loaded for: right after sign-in, `loaded` is still
  // true from the signed-out state for a moment - this keeps it false until
  // this user's data is in (no flash of an empty app).
  const [loadedFor, setLoadedFor] = useState(undefined);
  const userRef = useRef(userId);
  userRef.current = userId;
  const [error,   setError]   = useState(null);

  const loadData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoaded(false);
      const token = localStorage.getItem("access_token");
      if (!token) { setLoaded(true); return; }

      const data = await incomeAPI.getAll();
      setIncomes(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
      console.error("Failed to load income:", err);
      if (!silent) setIncomes([]);           // a quiet refresh that fails keeps what's there
    } finally {
      setLoaded(true);
      setLoadedFor(userRef.current);
    }
  }, []);

  // Load when a user logs in (or the page loads with a saved session),
  // and clear when they log out — a mount-only load would run before
  // login and never fetch again.
  useEffect(() => {
    if (!userId) {
      setIncomes([]);
      setLoaded(true);
      setLoadedFor(userId);
      return;
    }
    loadData();
  }, [userId, loadData]);

  async function addIncome(formData) {
    try {
      const newIncome = await incomeAPI.create({
        title:    formData.title,
        amount:   parseFloat(formData.amount),
        original_amount:   formData.original_amount,     // what was typed, when not CAD
        original_currency: formData.original_currency,
        category: formData.category,
        date:     formData.date,
        notes:    formData.notes || "",
      });
      setIncomes(prev => [newIncome, ...prev]);
    } catch (err) {
      throw new Error(err.message);
    }
  }

  async function updateIncome(id, formData) {
    try {
      const updated = await incomeAPI.update(id, {
        title:    formData.title,
        amount:   parseFloat(formData.amount),
        original_amount:   formData.original_amount,     // what was typed, when not CAD
        original_currency: formData.original_currency,
        category: formData.category,
        date:     formData.date,
        notes:    formData.notes || "",
      });
      setIncomes(prev => prev.map(i => i.id === id ? updated : i));
    } catch (err) {
      throw new Error(err.message);
    }
  }

  async function bulkDeleteIncomes(ids, label) {
    const result = await incomeAPI.bulkDelete(ids, label);
    const gone = new Set(ids);
    setIncomes(prev => prev.filter(x => !gone.has(x.id)));
    return result;
  }

  async function deleteIncome(id) {
    try {
      await incomeAPI.delete(id);
      setIncomes(prev => prev.filter(i => i.id !== id));
    } catch (err) {
      throw new Error(err.message);
    }
  }

  return {
    incomes, loaded: loaded && loadedFor === userId, error,
    addIncome, updateIncome, deleteIncome, bulkDeleteIncomes,
    reload: loadData,
  };
}