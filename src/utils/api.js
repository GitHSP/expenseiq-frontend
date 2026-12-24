// ─────────────────────────────────────────────
// api.js — all communication with Django backend
// ─────────────────────────────────────────────

const BASE_URL = process.env.REACT_APP_API_URL || "http://127.0.0.1:8000/api";

function getToken() {
  return localStorage.getItem("access_token");
}

function getHeaders(auth = true) {
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

// Access tokens are short-lived (15 min). When a request comes back 401,
// trade the refresh token for a new access token once and retry, so the user
// isn't logged out mid-session. Concurrent 401s share one refresh, because
// each refresh token can only be used once (they rotate).
let refreshInFlight = null;

function refreshAccessToken() {
  const refresh = localStorage.getItem("refresh_token");
  if (!refresh) return Promise.resolve(false);
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${BASE_URL}/auth/token/refresh/`, {
      method: "POST", headers: getHeaders(false),
      body: JSON.stringify({ refresh }),
    })
      .then(async res => {
        if (!res.ok) return false;
        const data = await res.json();
        localStorage.setItem("access_token", data.access);
        if (data.refresh) localStorage.setItem("refresh_token", data.refresh);
        return true;
      })
      .catch(() => false)
      .finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

async function authFetch(url, options = {}) {
  const res = await fetch(url, options);
  if (res.status !== 401 || !localStorage.getItem("refresh_token")) return res;
  if (!(await refreshAccessToken())) {
    // The session is over (expired, or revoked by a password change).
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    window.dispatchEvent(new Event("auth:expired"));
    return res;
  }
  const headers = { ...(options.headers || {}), Authorization: `Bearer ${getToken()}` };
  return fetch(url, { ...options, headers });
}

async function handleResponse(res) {
  if (res.status === 204) return null;
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || data.detail || JSON.stringify(data));
    err.status = res.status;
    throw err;
  }
  return data;
}

// ─────────────────────────────────────────────
// AUTH
// ─────────────────────────────────────────────
export const authAPI = {
  register: async (email, username, password, password2) => {
    const res = await fetch(`${BASE_URL}/auth/register/`, {
      method: "POST", headers: getHeaders(false),
      body: JSON.stringify({ email, username, password, password2 }),
    });
    return handleResponse(res);
  },
  login: async (email, password) => {
    const res = await fetch(`${BASE_URL}/auth/login/`, {
      method: "POST", headers: getHeaders(false),
      body: JSON.stringify({ email, password }),
    });
    return handleResponse(res);
  },
  logout: async (refresh_token) => {
    const res = await fetch(`${BASE_URL}/auth/logout/`, {
      method: "POST", headers: getHeaders(true),
      body: JSON.stringify({ refresh_token }),
    });
    return handleResponse(res);
  },
  // Second login step when two-factor is on.
  loginTwoFactor: async (mfaToken, code) => {
    const res = await fetch(`${BASE_URL}/auth/login/2fa/`, {
      method: "POST", headers: getHeaders(false),
      body: JSON.stringify({ mfa_token: mfaToken, code }),
    });
    return handleResponse(res);
  },
  logoutAll: async () => {
    const res = await authFetch(`${BASE_URL}/auth/logout-all/`, {
      method: "POST", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
  me: async () => {
    const res = await authFetch(`${BASE_URL}/auth/me/`, {
      method: "GET", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
  forgotPassword: async (email) => {
    const res = await fetch(`${BASE_URL}/auth/forgot-password/`, {
      method: "POST", headers: getHeaders(false),
      body: JSON.stringify({ email }),
    });
    return handleResponse(res);
  },
  resetPassword: async (uid, token, password) => {
    const res = await fetch(`${BASE_URL}/auth/reset-password/`, {
      method: "POST", headers: getHeaders(false),
      body: JSON.stringify({ uid, token, password }),
    });
    return handleResponse(res);
  },
  changePassword: async (currentPassword, newPassword, newPassword2) => {
    const res = await authFetch(`${BASE_URL}/auth/change-password/`, {
      method: "POST", headers: getHeaders(true),
      body: JSON.stringify({
        old_password:  currentPassword,
        new_password:  newPassword,
        new_password2: newPassword2,
      }),
    });
    const data = await handleResponse(res);
    // Changing the password signs out every other session; keep this one.
    if (data?.access_token) {
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);
    }
    return data;
  },
};

// ─────────────────────────────────────────────
// TWO-FACTOR (authenticator app)
// ─────────────────────────────────────────────
export const twoFactorAPI = {
  status: async () => handleResponse(await authFetch(`${BASE_URL}/auth/2fa/`, { headers: getHeaders(true) })),
  // Returns { qr_svg, secret, otpauth_uri } — not active until confirmed.
  setup: async () => handleResponse(await authFetch(`${BASE_URL}/auth/2fa/`, { method: "POST", headers: getHeaders(true) })),
  // Returns { enabled: true, backup_codes: [...] }.
  confirm: async (code) => handleResponse(await authFetch(`${BASE_URL}/auth/2fa/`, {
    method: "PUT", headers: getHeaders(true), body: JSON.stringify({ code }),
  })),
  disable: async (password, code) => handleResponse(await authFetch(`${BASE_URL}/auth/2fa/`, {
    method: "DELETE", headers: getHeaders(true), body: JSON.stringify({ password, code }),
  })),
  newBackupCodes: async (code) => handleResponse(await authFetch(`${BASE_URL}/auth/2fa/backup-codes/`, {
    method: "POST", headers: getHeaders(true), body: JSON.stringify({ code }),
  })),
};

// ─────────────────────────────────────────────
// EXPENSES
// ─────────────────────────────────────────────
// Whether the user follows statements only (expenses typed in are temporary).
// Asked once per sign-in (kept with the token, so another account asks again).
let statementsOnlyOn = { token: null, on: null };
const rememberStatementsOnly = d => { statementsOnlyOn = { token: localStorage.getItem("access_token"), on: Promise.resolve(!!d.on) }; return d; };

export const expensesAPI = {
  statementsOnly: async () => rememberStatementsOnly(await handleResponse(await authFetch(`${BASE_URL}/expenses/statements-only/`, {
    headers: getHeaders(true),
  }))),
  isStatementsOnly: () => {
    if (!statementsOnlyOn.on || statementsOnlyOn.token !== localStorage.getItem("access_token"))
      statementsOnlyOn = { token: localStorage.getItem("access_token"),
                           on: expensesAPI.statementsOnly().then(d => !!d.on).catch(() => { statementsOnlyOn = { token: null, on: null }; return false; }) };
    return statementsOnlyOn.on;
  },
  setStatementsOnly: async (on) => rememberStatementsOnly(await handleResponse(await authFetch(`${BASE_URL}/expenses/statements-only/`, {
    method: "POST", headers: getHeaders(true), body: JSON.stringify({ on }),
  }))),
  // Statements only: count bank deposits that aren't income yet.
  countDeposits: async () => rememberStatementsOnly(await handleResponse(await authFetch(`${BASE_URL}/expenses/statements-only/`, {
    method: "POST", headers: getHeaders(true), body: JSON.stringify({ deposits: true }),
  }))),
  bulkDelete: async (ids, label) => {
    const res = await authFetch(`${BASE_URL}/expenses/bulk-delete/`, {
      method: "POST", headers: getHeaders(true),
      body: JSON.stringify({ ids, label }),
    });
    return handleResponse(res);
  },
  getAll: async () => {
    const res = await authFetch(`${BASE_URL}/expenses/`, {
      method: "GET", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
  create: async (data) => {
    const res = await authFetch(`${BASE_URL}/expenses/`, {
      method: "POST", headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  update: async (id, data) => {
    const res = await authFetch(`${BASE_URL}/expenses/${id}/`, {
      method: "PUT", headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  delete: async (id) => {
    const res = await authFetch(`${BASE_URL}/expenses/${id}/`, {
      method: "DELETE", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
};

// ─────────────────────────────────────────────
// INCOME
// ─────────────────────────────────────────────
export const incomeAPI = {
  bulkDelete: async (ids, label) => {
    const res = await authFetch(`${BASE_URL}/income/bulk-delete/`, {
      method: "POST", headers: getHeaders(true),
      body: JSON.stringify({ ids, label }),
    });
    return handleResponse(res);
  },
  getAll: async () => {
    const res = await authFetch(`${BASE_URL}/income/`, {
      method: "GET", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
  create: async (data) => {
    const res = await authFetch(`${BASE_URL}/income/`, {
      method: "POST", headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  update: async (id, data) => {
    const res = await authFetch(`${BASE_URL}/income/${id}/`, {
      method: "PUT", headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  delete: async (id) => {
    const res = await authFetch(`${BASE_URL}/income/${id}/`, {
      method: "DELETE", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
};

// ─────────────────────────────────────────────
// FINANCIAL PLANNER API
// ─────────────────────────────────────────────
// ─────────────────────────────────────────────
// ACTIVITY HISTORY
// ─────────────────────────────────────────────
export const activityAPI = {
  // Newest first; pass `before` (the last id received) to page backwards.
  list: async ({ area, before, limit = 50 } = {}) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (area) params.set("area", area);
    if (before) params.set("before", String(before));
    const res = await authFetch(`${BASE_URL}/activity/?${params}`, {
      method: "GET", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
};

// ─────────────────────────────────────────────
// STATEMENT IMPORT
// ─────────────────────────────────────────────
export const statementsAPI = {
  // Upload PDF/CSV/OFX/QFX statements; returns parsed rows to review (nothing saved).
  preview: async (files) => {
    const body = new FormData();
    files.forEach(f => body.append("files", f));
    const headers = {};
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await authFetch(`${BASE_URL}/statements/preview/`, { method: "POST", headers, body });
    return handleResponse(res);
  },
  // Save the confirmed rows: [{ kind, title, amount, date, category, source }]
  // and tick the matched Planner checklist items (ids).
  importRows: async (filename, rows, checklistItems = []) => {
    const res = await authFetch(`${BASE_URL}/statements/import/`, {
      method: "POST", headers: getHeaders(true),
      body: JSON.stringify({ filename, rows, checklist_items: checklistItems }),
    });
    return handleResponse(res);
  },
  // Save whole statements: every row is kept on its account; rows with
  // `import` are also saved as expenses/income. See StatementImportView.
  importStatements: async (statements, checklistItems = []) => {
    const res = await authFetch(`${BASE_URL}/statements/import/`, {
      method: "POST", headers: getHeaders(true),
      body: JSON.stringify({ statements, checklist_items: checklistItems }),
    });
    return handleResponse(res);
  },
};

// ─────────────────────────────────────────────
// ACCOUNTS (built from uploaded statements)
// ─────────────────────────────────────────────
export const categoriesAPI = {
  list: async () => handleResponse(await authFetch(`${BASE_URL}/categories/`, { headers: getHeaders(true) })),
  // {action: "add", name, icon, color} · {action: "remove", name, move_to} · {action: "show", name}
  change: async (body) => handleResponse(await authFetch(`${BASE_URL}/categories/`, {
    method: "POST", headers: getHeaders(true), body: JSON.stringify(body),
  })),
};

export const accountsAPI = {
  incomeReview: async (month) => handleResponse(await authFetch(
    `${BASE_URL}/statements/income-review/${month ? `?month=${encodeURIComponent(month)}` : ""}`, { headers: getHeaders(true) })),
  resolveIncome: async (body) => handleResponse(await authFetch(`${BASE_URL}/statements/income-review/`, {
    method: "POST", headers: getHeaders(true), body: JSON.stringify(body),
  })),
  review: async (countOnly) => handleResponse(await authFetch(`${BASE_URL}/statements/review/${countOnly ? "?count=1" : ""}`, { headers: getHeaders(true) })),
  resolveReview: async (body) => handleResponse(await authFetch(`${BASE_URL}/statements/review/`, {
    method: "POST", headers: getHeaders(true), body: JSON.stringify(body),
  })),
  list: async () => handleResponse(await authFetch(`${BASE_URL}/statements/accounts/`, { headers: getHeaders(true) })),
  available: async () => handleResponse(await authFetch(`${BASE_URL}/statements/accounts/available/`, { headers: getHeaders(true) })),
  firstBalance: async (balance) => handleResponse(await authFetch(`${BASE_URL}/statements/accounts/available/`, {
    method: "POST", headers: getHeaders(true), body: JSON.stringify({ balance }),
  })),
  update: async (id, changes) => handleResponse(await authFetch(`${BASE_URL}/statements/accounts/${id}/`, {
    method: "PATCH", headers: getHeaders(true), body: JSON.stringify(changes),
  })),
  remove: async (id) => handleResponse(await authFetch(`${BASE_URL}/statements/accounts/${id}/`, {
    method: "DELETE", headers: getHeaders(true),
  })),
  merge: async (id, into) => handleResponse(await authFetch(`${BASE_URL}/statements/accounts/${id}/merge/`, {
    method: "POST", headers: getHeaders(true), body: JSON.stringify({ into }),
  })),
  moveStatement: async (id, account) => handleResponse(await authFetch(`${BASE_URL}/statements/${id}/`, {
    method: "PATCH", headers: getHeaders(true), body: JSON.stringify({ account }),
  })),
  removeStatement: async (id, deleteEntries) => handleResponse(await authFetch(
    `${BASE_URL}/statements/${id}/${deleteEntries ? "?delete_entries=1" : ""}`,
    { method: "DELETE", headers: getHeaders(true) },
  )),
  transactions: async ({ account, month, q } = {}) => {
    const params = new URLSearchParams();
    if (account) params.set("account", account);
    if (month) params.set("month", month);
    if (q) params.set("q", q);
    return handleResponse(await authFetch(`${BASE_URL}/statements/transactions/?${params}`, { headers: getHeaders(true) }));
  },
  setTransactionKind: async (id, kind, category) => handleResponse(await authFetch(`${BASE_URL}/statements/transactions/${id}/`, {
    method: "PATCH", headers: getHeaders(true), body: JSON.stringify({ kind, ...(category ? { category } : {}) }),
  })),
  // month: "YYYY-MM" (the month's bills it pays for) or null for "not for bills".
  setBillsMonth: async (id, month) => handleResponse(await authFetch(`${BASE_URL}/statements/transactions/${id}/`, {
    method: "PATCH", headers: getHeaders(true), body: JSON.stringify(month ? { bills_month: month } : { for_bills: false }),
  })),
  recurring: async () => handleResponse(await authFetch(`${BASE_URL}/statements/recurring/`, { headers: getHeaders(true) })),
  summary: async () => handleResponse(await authFetch(`${BASE_URL}/statements/summary/`, { headers: getHeaders(true) })),
  year: async (year) => handleResponse(await authFetch(`${BASE_URL}/statements/year/${year ? `?year=${year}` : ""}`, { headers: getHeaders(true) })),
  breakdown: async (month) => handleResponse(await authFetch(
    `${BASE_URL}/statements/breakdown/${month ? `?month=${encodeURIComponent(month)}` : ""}`, { headers: getHeaders(true) })),
  cards: async (months = 6) => handleResponse(await authFetch(
    `${BASE_URL}/statements/cards/?months=${encodeURIComponent(months)}`, { headers: getHeaders(true) })),
  rules: async () => handleResponse(await authFetch(`${BASE_URL}/statements/rules/`, { headers: getHeaders(true) })),
  addRule: async (rule) => handleResponse(await authFetch(`${BASE_URL}/statements/rules/`, {
    method: "POST", headers: getHeaders(true), body: JSON.stringify(rule),
  })),
  deleteRule: async (id) => handleResponse(await authFetch(`${BASE_URL}/statements/rules/${id}/`, {
    method: "DELETE", headers: getHeaders(true),
  })),
};

const FP_URL = `${BASE_URL}/fp`;

// My day: the week's hours, goals that need time, tasks and each day's plan.
const day = async (path, method = "GET", body) => handleResponse(await authFetch(`${FP_URL}/day/${path}`, {
  method, headers: getHeaders(true), ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
}));
// PRESTO trips (Analytics → Transit): read screenshots, check the days, save.
const transit = async (path = "", method = "GET", body) => handleResponse(await authFetch(`${BASE_URL}/transit/${path}`, {
  method, headers: getHeaders(true), ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
}));
export const transitAPI = {
  month: m => transit(m ? `?month=${encodeURIComponent(m)}` : ""),
  read: async (files) => {
    const body = new FormData();
    files.forEach(f => body.append("files", f));
    const token = getToken();
    return handleResponse(await authFetch(`${BASE_URL}/transit/read/`, {
      method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body,
    }));
  },
  arrange: shots => transit("arrange/", "POST", { shots }),
  save: rows => transit("", "POST", { rows }),
  remove: id => transit(`${id}/`, "DELETE"),
};
// Documents (encrypted on the server): list, upload, open, delete.
export const documentsAPI = {
  list: async (filter = {}) => {
    const q = new URLSearchParams(filter).toString();
    return handleResponse(await authFetch(`${FP_URL}/documents/${q ? `?${q}` : ""}`, { headers: getHeaders(true) }));
  },
  upload: async (file, fields = {}) => {
    const body = new FormData();
    body.append("file", file);
    Object.entries(fields).forEach(([k, v]) => v !== undefined && v !== null && body.append(k, v));
    const headers = {};
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
    return handleResponse(await authFetch(`${FP_URL}/documents/`, { method: "POST", headers, body }));
  },
  // Fetch the decrypted file and open it (PDF viewer on phones) or save it.
  open: async (doc) => {
    const res = await authFetch(`${FP_URL}/documents/${doc.id}/`, { headers: getHeaders(true) });
    if (!res.ok) throw new Error("Couldn't open that document.");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url; a.download = doc.name; a.target = "_blank"; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  },
  remove: async (id) => {
    const res = await authFetch(`${FP_URL}/documents/${id}/`, { method: "DELETE", headers: getHeaders(true) });
    if (!res.ok && res.status !== 204) throw new Error("Couldn't delete it.");
  },
};

// A full backup of the user's data (a .json.gz file), downloaded in the browser.
export const backupAPI = {
  download: async () => {
    const res = await authFetch(`${FP_URL}/backup/`, { headers: getHeaders(true) });
    if (!res.ok) throw new Error("Couldn't make the backup. Please try again.");
    const blob = await res.blob();
    const name = (res.headers.get("Content-Disposition") || "").match(/filename="([^"]+)"/)?.[1] || "glacier-backup.json.gz";
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return name;
  },
};

// The phone widget: a read-only key, made and turned off from Profile.
export const WIDGET_URL = `${FP_URL}/widget/`;
export const widgetAPI = {
  status: async () => handleResponse(await authFetch(`${FP_URL}/widget/key/`, { headers: getHeaders(true) })),
  create: async () => handleResponse(await authFetch(`${FP_URL}/widget/key/`, { method: "POST", headers: getHeaders(true) })),
  remove: async () => handleResponse(await authFetch(`${FP_URL}/widget/key/`, { method: "DELETE", headers: getHeaders(true) })),
};

// Admin only: users and the pages each can open.
export const adminAPI = {
  users: async () => handleResponse(await authFetch(`${FP_URL}/admin/users/`, { headers: getHeaders(true) })),
  setPages: async (id, pages) => handleResponse(await authFetch(`${FP_URL}/admin/users/${id}/`, {
    method: "PATCH", headers: getHeaders(true), body: JSON.stringify({ pages }),
  })),
  setEmails: async (id, emails) => handleResponse(await authFetch(`${FP_URL}/admin/users/${id}/`, {
    method: "PATCH", headers: getHeaders(true), body: JSON.stringify({ emails }),
  })),
};

// Citizenship record: trips, time before PR, addresses, work and study.
const citizen = async (path, method = "GET", body) => handleResponse(await authFetch(`${FP_URL}/citizen/${path}`, {
  method, headers: getHeaders(true), ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
}));
export const citizenAPI = {
  get: () => citizen(""),
  save: (data) => citizen("", "PUT", data),
  add: (kind, data) => citizen(`${kind}/`, "POST", data),
  update: (kind, id, data) => citizen(`${kind}/${id}/`, "PATCH", data),
  remove: (kind, id) => citizen(`${kind}/${id}/`, "DELETE"),
};

// The private 8-week plan (My day).
const well = async (path, method = "GET", body) => handleResponse(await authFetch(`${FP_URL}/well/${path}`, {
  method, headers: getHeaders(true), ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
}));
export const wellAPI = {
  get: () => well(""),
  start: (data) => well("", "POST", data),
  end: () => well("", "DELETE"),
  tick: (data) => well("tick/", "POST", data),
  checkin: (data) => well("checkin/", "PUT", data),
};

export const dayAPI = {
  get: () => day(""),
  saveProfile: (data) => day("profile/", "PUT", data),
  saveWeek: (data) => day("week/", "PUT", data),
  addGoal: (data) => day("goals/", "POST", data),
  updateGoal: (id, data) => day(`goals/${id}/`, "PATCH", data),
  deleteGoal: (id) => day(`goals/${id}/`, "DELETE"),
  addTask: (data) => day("tasks/", "POST", data),
  deleteTask: (id) => day(`tasks/${id}/`, "DELETE"),
  plan: (data) => day("plan/", "POST", data),
  updateSlot: (id, data) => day(`slots/${id}/`, "PATCH", data),
  smoke: (data) => day("smoke/", "POST", data),
};

export const financialPlannerAPI = {

  // ── Debts ──
  getDebts: async () => {
    const res = await authFetch(`${FP_URL}/debts/`, {
      method: "GET", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
  createDebt: async (data) => {
    const res = await authFetch(`${FP_URL}/debts/`, {
      method: "POST", headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  updateDebt: async (id, data) => {
    const res = await authFetch(`${FP_URL}/debts/${id}/`, {
      method: "PATCH", headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  // The user's own payoff order (debt ids, first = first), or null for highest interest first.
  setDebtOrder: async (order) => {
    const res = await authFetch(`${FP_URL}/debts/priority/`, { method: "POST", headers: getHeaders(true), body: JSON.stringify({ order }) });
    return handleResponse(res);
  },
  deleteDebt: async (id) => {
    const res = await authFetch(`${FP_URL}/debts/${id}/`, {
      method: "DELETE", headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // ── Recurring payments ──
  getRecurring: async () => {
    const res = await authFetch(`${FP_URL}/recurring/`, {
      method: "GET", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
  createRecurring: async (data) => {
    const res = await authFetch(`${FP_URL}/recurring/`, {
      method: "POST", headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  updateRecurring: async (id, data) => {
    const res = await authFetch(`${FP_URL}/recurring/${id}/`, {
      method: "PATCH", headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  deleteRecurring: async (id) => {
    const res = await authFetch(`${FP_URL}/recurring/${id}/`, {
      method: "DELETE", headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // ── Hourly pay: planned, expected (from hours) and actual income ──
  // A month's pay that isn't in Glacier as income yet ("2026-12").
  getExpectedIncome: async (month) => handleResponse(await authFetch(`${FP_URL}/expected-income/?month=${month}`, { method: "GET", headers: getHeaders(true) })),
  getPayHours: async () => handleResponse(await authFetch(`${FP_URL}/pay-hours/`, { method: "GET", headers: getHeaders(true) })),
  savePayHours: async (data) => handleResponse(await authFetch(`${FP_URL}/pay-hours/`, {
    method: "PUT", headers: getHeaders(true), body: JSON.stringify(data),
  })),

  // ── Investments (insurance, chits, RDs) and net worth ──
  getInvestments: async () => {
    const res = await authFetch(`${FP_URL}/investments/`, { method: "GET", headers: getHeaders(true) });
    return handleResponse(res);
  },
  createInvestment: async (data) => {
    const res = await authFetch(`${FP_URL}/investments/`, {
      method: "POST", headers: getHeaders(true), body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  // Aurora reads a policy's documents; onEvent gets each streamed line
  // ({t: "step" | "text" | "done" | "error", ...}) as it arrives.
  readPolicyDocuments: async (id, documents, onEvent, signal) => {
    const res = await authFetch(`${FP_URL}/investments/${id}/read/`, {
      method: "POST", headers: getHeaders(true), body: JSON.stringify({ documents }), signal,
    });
    if (!res.ok) {
      let msg = "Aurora couldn't start reading.";
      try { msg = (await res.json()).error || msg; } catch { /* not JSON */ }
      throw new Error(msg);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (line) onEvent(JSON.parse(line));
      }
    }
    if (buf.trim()) onEvent(JSON.parse(buf.trim()));
  },
  updateInvestment: async (id, data) => {
    const res = await authFetch(`${FP_URL}/investments/${id}/`, {
      method: "PATCH", headers: getHeaders(true), body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  deleteInvestment: async (id) => {
    const res = await authFetch(`${FP_URL}/investments/${id}/`, { method: "DELETE", headers: getHeaders(true) });
    return handleResponse(res);
  },
  addInvestmentPayment: async (id, data) => {
    const res = await authFetch(`${FP_URL}/investments/${id}/payments/`, {
      method: "POST", headers: getHeaders(true), body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  deleteInvestmentPayment: async (id, paymentId) => {
    const res = await authFetch(`${FP_URL}/investments/${id}/payments/${paymentId}/`, {
      method: "DELETE", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
  getSavingsOverview: async () => handleResponse(await authFetch(`${FP_URL}/savings-overview/`, { headers: getHeaders(true) })),
  getGoals: async () => {
    const res = await authFetch(`${FP_URL}/goals/`, { method: "GET", headers: getHeaders(true) });
    return handleResponse(res);
  },
  addGoal: async (data) => {
    const res = await authFetch(`${FP_URL}/goals/`, { method: "POST", headers: getHeaders(true), body: JSON.stringify(data) });
    return handleResponse(res);
  },
  updateGoal: async (id, data) => {
    const res = await authFetch(`${FP_URL}/goals/${id}/`, { method: "PATCH", headers: getHeaders(true), body: JSON.stringify(data) });
    return handleResponse(res);
  },
  deleteGoal: async (id) => {
    const res = await authFetch(`${FP_URL}/goals/${id}/`, { method: "DELETE", headers: getHeaders(true) });
    return res.ok ? null : handleResponse(res);
  },
  // Analytics > Insights: cash flow forecast, interest and fees, subscriptions, trends, habit cost.
  getInsights: async () => handleResponse(await authFetch(`${FP_URL}/insights/`, { headers: getHeaders(true) })),
  // Card usage plan: a target % per month, and what to pay each card this month.
  getUsagePlan: async () => handleResponse(await authFetch(`${FP_URL}/usage-plan/`, { headers: getHeaders(true) })),
  saveUsagePlan: async (targets) => handleResponse(await authFetch(`${FP_URL}/usage-plan/`, {
    method: "PUT", headers: getHeaders(true), body: JSON.stringify({ targets }),
  })),
  // Upcoming: every payment and paycheque to the end of the month, with the balance after each.
  getUpcoming: async () => handleResponse(await authFetch(`${FP_URL}/upcoming/`, { headers: getHeaders(true) })),
  // Home's Today block: safe to spend, next payday, below zero, how full each card is.
  getTodayMoney: async () => handleResponse(await authFetch(`${FP_URL}/today-money/`, { headers: getHeaders(true) })),
  // Planner payments ticked this month that no chequing statement shows yet.
  getNotOnStatement: async () => handleResponse(await authFetch(`${FP_URL}/not-on-statement/`, { headers: getHeaders(true) })),
  // "Did I pay extra?": this month per card, and extra payments outside the plan.
  getExtraPaid: async () => handleResponse(await authFetch(`${FP_URL}/extra-paid/`, { headers: getHeaders(true) })),
  addExtraPaid: async (body) => handleResponse(await authFetch(`${FP_URL}/extra-paid/`, {
    method: "POST", headers: getHeaders(true), body: JSON.stringify(body),
  })),
  removeExtraPaid: async (id) => handleResponse(await authFetch(`${FP_URL}/extra-paid/${id}/`, {
    method: "DELETE", headers: getHeaders(true),
  })),
  getPaydayPlan: async () => handleResponse(await authFetch(`${FP_URL}/payday-plan/`, { headers: getHeaders(true) })),
  getCredit: async () => handleResponse(await authFetch(`${FP_URL}/credit/`, { headers: getHeaders(true) })),
  addCredit: async (body) => handleResponse(await authFetch(`${FP_URL}/credit/`, {
    method: "POST", headers: getHeaders(true), body: JSON.stringify(body),
  })),
  // {strategy: "avalanche" | "usage"} and/or {step_down: {start, step, months}}
  saveCardPlan: async (body) => handleResponse(await authFetch(`${FP_URL}/usage-plan/`, {
    method: "PUT", headers: getHeaders(true), body: JSON.stringify(body),
  })),
  getDebtHistory: async () => {
    const res = await authFetch(`${FP_URL}/debts/history/`, { method: "GET", headers: getHeaders(true) });
    return handleResponse(res);
  },
  getReminders: async () => {
    const res = await authFetch(`${FP_URL}/reminders/`, { method: "GET", headers: getHeaders(true) });
    return handleResponse(res);
  },
  getRecap: async (month) => {
    const res = await authFetch(`${FP_URL}/recap/${month ? `?month=${month}` : ""}`, { method: "GET", headers: getHeaders(true) });
    return handleResponse(res);
  },
  getBudgets: async () => {
    const res = await authFetch(`${FP_URL}/budgets/`, { method: "GET", headers: getHeaders(true) });
    return handleResponse(res);
  },
  addBudget: async (data) => {
    const res = await authFetch(`${FP_URL}/budgets/`, { method: "POST", headers: getHeaders(true), body: JSON.stringify(data) });
    return handleResponse(res);
  },
  deleteBudget: async (id) => {
    const res = await authFetch(`${FP_URL}/budgets/${id}/`, { method: "DELETE", headers: getHeaders(true) });
    return res.ok ? null : handleResponse(res);
  },
  // Rupee payments gathered into one or two transfers a month (inrPerCad: the app's rate).
  indiaTransfers: async (inrPerCad) => handleResponse(await authFetch(
    `${FP_URL}/india-transfers/${inrPerCad ? `?inr_per_cad=${inrPerCad}` : ""}`, { headers: getHeaders(true) })),
  indiaTransferSent: async (month, labels, undo = false) => handleResponse(await authFetch(
    `${FP_URL}/india-transfers/sent/`, { method: undo ? "DELETE" : "POST", headers: getHeaders(true), body: JSON.stringify({ month, labels }) })),
  getRates: async () => {
    const res = await authFetch(`${FP_URL}/rates/`, { headers: getHeaders() });
    return handleResponse(res);
  },
  refreshRates: async (rates) => {
    const res = await authFetch(`${FP_URL}/refresh-rates/`, { method: "POST", headers: getHeaders(true), body: JSON.stringify({ rates }) });
    return handleResponse(res);
  },
  getCashFlow: async ({ days, balance, from, to, keep } = {}) => {
    const q = new URLSearchParams();
    if (days) q.set("days", days);
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    if (keep) q.set("keep", keep);
    if (balance !== null && balance !== undefined) q.set("balance", balance);
    const res = await authFetch(`${FP_URL}/cash-flow/?${q}`, { method: "GET", headers: getHeaders(true) });
    return handleResponse(res);
  },
  getOutlook: async ({ targetMonths, budget, debts, whatifExtra, whatifLump, usage } = {}) => {
    const q = new URLSearchParams();
    if (usage) q.set("usage", usage);
    if (debts) q.set("debts", debts);
    if (whatifExtra > 0) q.set("whatif_extra", whatifExtra.toFixed(2));
    if (whatifLump > 0) q.set("whatif_lump", whatifLump.toFixed(2));
    if (targetMonths) q.set("target_months", targetMonths);
    if (budget !== null && budget !== undefined) q.set("budget", budget);
    const res = await authFetch(`${FP_URL}/outlook/?${q}`, { method: "GET", headers: getHeaders(true) });
    return handleResponse(res);
  },
  comparePlans: async (debts) => handleResponse(await authFetch(`${FP_URL}/compare-plans/${debts ? `?debts=${debts}` : ""}`, { headers: getHeaders(true) })),
  getFunds:   async () => handleResponse(await authFetch(`${FP_URL}/funds/`, { headers: getHeaders(true) })),
  addFund:    async (data) => handleResponse(await authFetch(`${FP_URL}/funds/`, { method: "POST", headers: getHeaders(true), body: JSON.stringify(data) })),
  updateFund: async (id, data) => handleResponse(await authFetch(`${FP_URL}/funds/${id}/`, { method: "PATCH", headers: getHeaders(true), body: JSON.stringify(data) })),
  deleteFund: async (id) => handleResponse(await authFetch(`${FP_URL}/funds/${id}/`, { method: "DELETE", headers: getHeaders(true) })),
  getForecast: async () => handleResponse(await authFetch(`${FP_URL}/forecast/`, { headers: getHeaders(true) })),
  saveHomeAccount: async (data) => handleResponse(await authFetch(`${FP_URL}/home-account/`, { method: "PUT", headers: getHeaders(true), body: JSON.stringify(data) })),
  deleteHomeAccount: async () => handleResponse(await authFetch(`${FP_URL}/home-account/`, { method: "DELETE", headers: getHeaders(true) })),
  getShortfall: async (trip) => handleResponse(await authFetch(`${FP_URL}/shortfall/${trip ? `?left=${trip.left}&returned=${trip.returned}&destination=${encodeURIComponent(trip.destination || "")}` : ""}`, { headers: getHeaders(true) })),
  fixShortfall: async (month, changes) => handleResponse(await authFetch(`${FP_URL}/shortfall/`, { method: "POST", headers: getHeaders(true), body: JSON.stringify({ month, changes }) })),
  undoShortfallFix: async (id) => handleResponse(await authFetch(`${FP_URL}/shortfall/${id}/`, { method: "DELETE", headers: getHeaders(true) })),
  getPremiumCheck: async () => handleResponse(await authFetch(`${FP_URL}/premium-check/`, { headers: getHeaders(true) })),
  getInvestRoom: async () => handleResponse(await authFetch(`${FP_URL}/invest-room/`, { headers: getHeaders(true) })),
  getNetWorth: async () => {
    const res = await authFetch(`${FP_URL}/net-worth/`, { method: "GET", headers: getHeaders(true) });
    return handleResponse(res);
  },

  // ── Emergency Fund ──
  getEmergencyFund: async () => {
    const res = await authFetch(`${FP_URL}/emergency-fund/`, {
      method: "GET", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
  updateEmergencyFund: async (data) => {
    const res = await authFetch(`${FP_URL}/emergency-fund/`, {
      method: "PATCH", headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // ── Monthly Plan ──
  getCurrentPlan: async () => {
    const res = await authFetch(`${FP_URL}/plans/current/`, {
      method: "GET", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
  getNextMonthPlan: async () => {
    const res = await authFetch(`${FP_URL}/plans/next/`, {
      method: "GET", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
  updatePlan: async (id, data) => {
    const res = await authFetch(`${FP_URL}/plans/${id}/`, {
      method: "PATCH", headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // ── Rollover ──
  rollover: async () => {
    const res = await authFetch(`${FP_URL}/plans/rollover/`, {
      method: "POST", headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // ── Generate Checklist ──
  generateChecklist: async () => {
    const res = await authFetch(`${FP_URL}/plans/generate-checklist/`, {
      method: "POST", headers: getHeaders(true),
    });
    return handleResponse(res);
  },


  // ── Checklist ──
  getChecklist: async (planId) => {
    const res = await authFetch(`${FP_URL}/plans/${planId}/checklist/`, {
      method: "GET", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
  createChecklist: async (planId, data) => {
    const res = await authFetch(`${FP_URL}/plans/${planId}/checklist/`, {
      method: "POST", headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  // amount (CAD): what was actually paid, when it isn't the planned amount.
  // adjustBalance false: mark it paid but leave the debt's balance to the statement.
  toggleChecklist: async (id, amount, adjustBalance = true) => {
    const body = { ...(amount ? { amount } : {}), ...(adjustBalance === false ? { adjust_balance: false } : {}) };
    const res = await authFetch(`${FP_URL}/checklist/${id}/toggle/`, {
      method: "POST", headers: getHeaders(true),
      ...(Object.keys(body).length ? { body: JSON.stringify(body) } : {}),
    });
    return handleResponse(res);
  },
  deleteChecklist: async (id) => {
    const res = await authFetch(`${FP_URL}/checklist/${id}/`, {
      method: "DELETE", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
};

// ─────────────────────────────────────────────
// AI ASSISTANT
// ─────────────────────────────────────────────
// Stateless proxy — sends the full message history the frontend owns
// (from IndexedDB) on every call; the backend never stores it.
// The exchange rates the app has loaded (CAD base), so Aurora quotes the same ones.
function appRates() {
  try {
    const rates = JSON.parse(localStorage.getItem("expenseiq_rates") || "null");
    const time = parseInt(localStorage.getItem("expenseiq_rates_time") || "0", 10);
    if (!rates || typeof rates !== "object") return {};
    return { rates, ...(time ? { rates_time: new Date(time).toISOString() } : {}) };
  } catch { return {}; }
}

export const assistantAPI = {
  // What Aurora would flag right now (price rises, fees, cards near limit...).
  alerts: async () => handleResponse(await authFetch(`${BASE_URL}/assistant/alerts/`, { headers: getHeaders(true) })),
  // What Aurora knows about you (notes saved from your own words); remove one or all.
  memories: async () => handleResponse(await authFetch(`${BASE_URL}/assistant/memories/`, { headers: getHeaders(true) })),
  forgetMemory: async (id) => handleResponse(await authFetch(`${BASE_URL}/assistant/memories/`, {
    method: "DELETE", headers: getHeaders(true), body: JSON.stringify({ id }),
  })),
  forgetAllMemories: async () => handleResponse(await authFetch(`${BASE_URL}/assistant/memories/`, {
    method: "DELETE", headers: getHeaders(true), body: JSON.stringify({ all: true }),
  })),
  // Your often-asked questions (learned) and the common ones; hide one of yours.
  quickQuestions: async () => handleResponse(await authFetch(`${BASE_URL}/assistant/quick-questions/`, { headers: getHeaders(true) })),
  hideQuickQuestion: async (text) => handleResponse(await authFetch(`${BASE_URL}/assistant/quick-questions/`, {
    method: "DELETE", headers: getHeaders(true), body: JSON.stringify({ text }),
  })),
  // forceAi: skip the quick answers (the user said a quick answer missed the point).
  // requestId + signal: so Stop can cancel it here and tell the server to stop too.
  // pro: answer with Aurora Pro (a stronger model that costs more), chosen per message.
  chat: async (messages, { forceAi = false, pro = false, requestId, signal } = {}) => {
    const res = await authFetch(`${BASE_URL}/assistant/chat/`, {
      method: "POST", headers: getHeaders(true), signal,
      body: JSON.stringify({ messages, ...(forceAi ? { force_ai: true } : {}), ...(pro ? { pro: true } : {}), ...(requestId ? { request_id: requestId } : {}),
                             ...appRates() }),
    });
    return handleResponse(res);
  },
  stopChat: async (requestId) => handleResponse(await authFetch(`${BASE_URL}/assistant/chat/stop/`, {
    method: "POST", headers: getHeaders(true), body: JSON.stringify({ request_id: requestId }),
  })),

  // ── Phase 2: sync — server only ever sees opaque ciphertext ──
  getEncryptionKey: async () => {
    const res = await authFetch(`${BASE_URL}/assistant/encryption-key/`, {
      method: "GET", headers: getHeaders(true),
    });
    if (res.status === 404) return null;
    return handleResponse(res);
  },
  setEncryptionKey: async (data) => {
    const res = await authFetch(`${BASE_URL}/assistant/encryption-key/`, {
      method: "PUT", headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  pullMessages: async (since) => {
    const qs = since ? `?since=${encodeURIComponent(since)}` : "";
    const res = await authFetch(`${BASE_URL}/assistant/sync/messages/${qs}`, {
      method: "GET", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
  pushMessages: async (messages) => {
    const res = await authFetch(`${BASE_URL}/assistant/sync/messages/`, {
      method: "POST", headers: getHeaders(true),
      body: JSON.stringify({ messages }),
    });
    return handleResponse(res);
  },
  clearSyncedMessages: async () => {
    const res = await authFetch(`${BASE_URL}/assistant/sync/messages/`, {
      method: "DELETE", headers: getHeaders(true),
    });
    return handleResponse(res);
  },
};