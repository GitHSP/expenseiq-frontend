import { useState } from "react";
import { authAPI, backupAPI }  from "../utils/api";
import Icon, { IconLabel } from "../components/Icon";
import SecurityTab from "../components/SecurityTab";
import PhoneWidget from "../components/PhoneWidget";

// Backup: everything in one file, emailed every Sunday, or downloaded now.
function BackupTab() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  async function download() {
    setBusy(true); setNote("");
    try { setNote(`Saved ${await backupAPI.download()}.`); }
    catch (e) { setNote(e.message); }
    finally { setBusy(false); }
  }
  return (
    <div className="card">
      <div className="card-title" style={{ marginBottom:8 }}>Backup</div>
      <div style={{ fontSize:13, color:"var(--muted)", lineHeight:1.6, marginBottom:16 }}>
        One file with everything you've entered: expenses, statements, Planner, debts, investments and policy plans,
        goals, My day and Aurora's notes. It's emailed to you every <strong>Sunday morning</strong>.
        Your password and security keys are never included. Keep the file somewhere safe; it's your financial data.
      </div>
      <button className="btn-primary" onClick={download} disabled={busy} style={{ padding:"10px 20px" }}>
        {busy ? "Preparing..." : "Download backup now"}
      </button>
      {note && <div style={{ fontSize:13, color:"var(--muted)", marginTop:10 }}>{note}</div>}
    </div>
  );
}

export default function Profile({ user, onLogout, onLogoutEverywhere }) {
  const [tab,         setTab]         = useState("profile");
  const [username,    setUsername]    = useState(user?.username || "");
  const [email] = useState(user?.email || "");
  const [currentPass, setCurrentPass] = useState("");
  const [newPass,     setNewPass]     = useState("");
  const [newPass2,    setNewPass2]    = useState("");
  const [loading,     setLoading]     = useState(false);
  const [success,     setSuccess]     = useState("");
  const [error,       setError]       = useState("");

  const inputStyle = {
    width:        "100%",
    background:   "var(--card)",
    border:       "1px solid var(--border)",
    borderRadius: "8px",
    padding:      "10px 12px",
    color:        "var(--text)",
    fontSize:     "13.5px",
    fontFamily:   "inherit",
    fontWeight:   500,
    outline:      "none",
    boxSizing:    "border-box",
  };

  const labelStyle = {
    display:       "block",
    fontSize:      "11px",
    color:         "var(--muted2)",
    fontWeight:    600,
    textTransform: "uppercase",
    letterSpacing: "0.6px",
    marginBottom:  "5px",
  };

  async function handleChangePassword() {
    if (!currentPass || !newPass || !newPass2) {
      setError("Please fill in all fields"); return;
    }
    if (newPass !== newPass2) {
      setError("New passwords do not match"); return;
    }
    if (newPass.length < 8) {
      setError("Password must be at least 8 characters"); return;
    }
    setError("");
    setLoading(true);
    try {
      await authAPI.changePassword(currentPass, newPass, newPass2);
      setSuccess("Password changed successfully!");
      setCurrentPass(""); setNewPass(""); setNewPass2("");
    } catch (err) {
      setError(err.message || "Failed to change password");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div style={{ marginBottom:28 }}>
        <div className="page-title">Profile</div>
        <div className="page-sub">Manage your account settings</div>
      </div>

      {/* Avatar card */}
      <div className="card" style={{ marginBottom:20, display:"flex", alignItems:"center", gap:20 }}>
        <div style={{
          width:         72,
          height:        72,
          borderRadius:  "50%",
          background:    "var(--accent)",
          display:       "flex",
          alignItems:    "center",
          justifyContent:"center",
          fontSize:      28,
          fontWeight:    800,
          color:         "var(--accent-ink)",
          flexShrink:    0,
        }}>
          {user?.username?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || "U"}
        </div>
        <div>
          <div style={{ fontWeight:800, fontSize:18, color:"var(--text)", letterSpacing:"-0.4px" }}>
            {user?.username || "User"}
          </div>
          <div style={{ fontSize:13, color:"var(--muted)", marginTop:2 }}>
            {user?.email}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{
        display:      "flex",
        gap:          4,
        marginBottom: 20,
        background:   "var(--card)",
        border:       "1px solid var(--border)",
        borderRadius: 10,
        padding:      4,
        width:        "fit-content",
      }}>
        {[
          { id:"profile",  label:"Profile",  icon:"user"    },
          { id:"password", label:"Password", icon:"lock"    },
          { id:"security", label:"Security", icon:"shield-check" },
          { id:"backup",   label:"Backup",   icon:"download" },
          { id:"widget",   label:"Widget",   icon:"smartphone" },
          { id:"danger",   label:"Danger",   icon:"warning" },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => { setTab(t.id); setError(""); setSuccess(""); }}
            style={{
              background:  tab === t.id ? "var(--accent)" : "transparent",
              color:       tab === t.id ? "var(--accent-ink)"    : "var(--muted)",
              border:      "none",
              padding:     "8px 18px",
              borderRadius:7,
              fontWeight:  600,
              fontSize:    13,
              fontFamily:  "inherit",
              cursor:      "pointer",
              transition:  "all 0.15s",
              display:     "inline-flex",
              alignItems:  "center",
              gap:         6,
            }}
          >
            <Icon name={t.icon} size={14} />
            {t.label}
          </button>
        ))}
      </div>

      {/* Success / Error messages */}
      {success && (
        <div style={{
          background:"var(--pos-bg)", border:"1px solid var(--pos-border)",
          borderRadius:8, padding:"10px 14px",
          fontSize:13, color:"#059669", fontWeight:500,
          marginBottom:16, display:"flex", alignItems:"center", gap:8,
        }}>
          <Icon name="check-circle" size={15} /> {success}
        </div>
      )}
      {error && (
        <div style={{
          background:"var(--neg-bg)", border:"1px solid var(--neg-border)",
          borderRadius:8, padding:"10px 14px",
          fontSize:13, color:"#e11d48", fontWeight:500,
          marginBottom:16, display:"flex", alignItems:"center", gap:8,
        }}>
          <Icon name="warning" size={15} /> {error}
        </div>
      )}

      {/* Profile tab */}
      {tab === "profile" && (
        <div className="card">
          <div className="card-title" style={{ marginBottom:20 }}>Account Information</div>
          <div className="form-group">
            <label style={labelStyle}>Username</label>
            <input
              style={inputStyle}
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Your username"
            />
          </div>
          <div className="form-group">
            <label style={labelStyle}>Email</label>
            <input
              style={{ ...inputStyle, background:"var(--bg)", color:"var(--muted)" }}
              value={email}
              disabled
            />
            <div style={{ fontSize:11, color:"var(--faint2)", marginTop:4 }}>
              Email cannot be changed
            </div>
          </div>
          <div style={{
            background:"var(--accent-bg)", border:"1px solid var(--accent-border)",
            borderRadius:8, padding:"12px 14px", marginTop:8,
            fontSize:12, color:"var(--accent-text)", display:"flex", alignItems:"center", gap:8,
          }}>
            <Icon name="lightbulb" size={14} /> Profile editing coming soon — for now your username and email are set at registration.
          </div>
        </div>
      )}

      {/* Password tab */}
      {tab === "password" && (
        <div className="card">
          <div className="card-title" style={{ marginBottom:20 }}>Change Password</div>
          <div className="form-group">
            <label style={labelStyle}>Current Password</label>
            <input
              style={inputStyle}
              type="password"
              placeholder="Your current password"
              value={currentPass}
              onChange={e => setCurrentPass(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label style={labelStyle}>New Password</label>
            <input
              style={inputStyle}
              type="password"
              placeholder="Min 8 characters"
              value={newPass}
              onChange={e => setNewPass(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label style={labelStyle}>Confirm New Password</label>
            <input
              style={inputStyle}
              type="password"
              placeholder="Repeat new password"
              value={newPass2}
              onChange={e => setNewPass2(e.target.value)}
            />
          </div>
          <button
            className="btn-primary"
            onClick={handleChangePassword}
            disabled={loading}
            style={{ opacity: loading ? 0.7 : 1, padding:"10px 24px" }}
          >
            {loading ? "Changing..." : "Change Password"}
          </button>
        </div>
      )}

      {tab === "security" && <SecurityTab />}

      {tab === "backup" && <BackupTab />}
      {tab === "widget" && <PhoneWidget />}

      {/* Danger zone tab */}
      {tab === "danger" && (
        <div className="card" style={{ border:"1.5px solid var(--neg-border)" }}>
          <div className="card-title" style={{ marginBottom:6, color:"#e11d48" }}>
            <IconLabel name="warning" size={15}>Danger Zone</IconLabel>
          </div>
          <div style={{ fontSize:13, color:"var(--muted)", marginBottom:20 }}>
            These actions are permanent and cannot be undone.
          </div>
          <div style={{
            display:      "flex",
            justifyContent:"space-between",
            alignItems:   "center",
            padding:      "14px",
            background:   "var(--neg-bg)",
            borderRadius: 8,
            border:       "1px solid var(--neg-border)",
            marginBottom: 10,
          }}>
            <div>
              <div style={{ fontWeight:700, fontSize:13, color:"var(--text)" }}>Sign out of all devices</div>
              <div style={{ fontSize:12, color:"var(--muted)", marginTop:2 }}>Ends every session — phone, laptop, everywhere — including this one</div>
            </div>
            <button
              onClick={() => window.confirm("Sign out of Glacier on every device?") && (onLogoutEverywhere || onLogout)()}
              style={{
                background:   "var(--neg-bg)",
                color:        "#e11d48",
                border:       "1px solid var(--neg-border)",
                padding:      "8px 16px",
                borderRadius: 8,
                fontWeight:   600,
                fontSize:     12,
                cursor:       "pointer",
                fontFamily:   "inherit",
              }}
            >
              Sign Out
            </button>
          </div>
        </div>
      )}
    </>
  );
}