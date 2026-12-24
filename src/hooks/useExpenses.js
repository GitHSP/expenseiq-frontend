import { useState, useEffect, useCallback, useRef } from "react";
import { expensesAPI }                      from "../utils/api";

export function useExpenses(userId) {
  const [expenses, setExpenses] = useState([]);
  const [loaded,   setLoaded]   = useState(false);
  // Which user the data was loaded for: right after sign-in, `loaded` is still
  // true from the signed-out state for a moment - this keeps it false until
  // this user's data is in (no flash of an empty app).
  const [loadedFor, setLoadedFor] = useState(undefined);
  const userRef = useRef(userId);
  userRef.current = userId;
  const [error,    setError]    = useState(null);

  const loadData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoaded(false);
      const token = localStorage.getItem("access_token");
      if (!token) { setLoaded(true); return; }

      const expensesData = await expensesAPI.getAll();
      setExpenses(Array.isArray(expensesData) ? expensesData : []);

    } catch (err) {
      setError(err.message);
      console.error("Failed to load expenses:", err);
      if (!silent) setExpenses([]);          // a quiet refresh that fails keeps what's there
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
      setExpenses([]);
      setLoaded(true);
      setLoadedFor(userId);
      return;
    }
    loadData();
  }, [userId, loadData]);

  async function addExpense(formData) {
    try {
      const newExpense = await expensesAPI.create({
        title:    formData.title,
        amount:   parseFloat(formData.amount),
        original_amount:   formData.original_amount,     // what was typed, when not CAD
        original_currency: formData.original_currency,
        category: formData.category,
        date:     formData.date,
        tags:     typeof formData.tags === "string"
                    ? formData.tags.split(",").map(t => t.trim()).filter(Boolean)
                    : formData.tags || [],
        notes:    formData.notes || "",
        // Following statements: temporary unless it's never on one (cash, abroad).
        ...(formData.pending !== undefined ? { pending: formData.pending } : {}),
      });
      setExpenses(prev => [newExpense, ...prev]);
    } catch (err) {
      throw new Error(err.message);
    }
  }

  async function updateExpense(id, formData) {
    try {
      const updated = await expensesAPI.update(id, {
        title:    formData.title,
        amount:   parseFloat(formData.amount),
        original_amount:   formData.original_amount,     // what was typed, when not CAD
        original_currency: formData.original_currency,
        category: formData.category,
        date:     formData.date,
        tags:     typeof formData.tags === "string"
                    ? formData.tags.split(",").map(t => t.trim()).filter(Boolean)
                    : formData.tags || [],
        notes:    formData.notes || "",
        ...(formData.pending !== undefined ? { pending: formData.pending } : {}),
      });
      setExpenses(prev => prev.map(e => e.id === id ? updated : e));
    } catch (err) {
      throw new Error(err.message);
    }
  }

  async function bulkDeleteExpenses(ids, label) {
    const result = await expensesAPI.bulkDelete(ids, label);
    const gone = new Set(ids);
    setExpenses(prev => prev.filter(x => !gone.has(x.id)));
    return result;
  }

  async function deleteExpense(id) {
    try {
      await expensesAPI.delete(id);
      setExpenses(prev => prev.filter(e => e.id !== id));
    } catch (err) {
      throw new Error(err.message);
    }
  }

  return {
    expenses, loaded: loaded && loadedFor === userId, error,
    addExpense, updateExpense, deleteExpense, bulkDeleteExpenses,
    reload: loadData,
  };
}
