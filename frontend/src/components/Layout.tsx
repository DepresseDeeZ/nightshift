import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

interface NavItem {
  to: string;
  label: string;
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, isMsp, logout, refreshProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  // MFA enrollment modal state
  const [mfaOpen, setMfaOpen] = useState(false);
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaUri, setMfaUri] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [mfaLoading, setMfaLoading] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mfaOpen) {
        setMfaOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mfaOpen]);

  const navItems: NavItem[] = isMsp
    ? [
        { to: "/", label: "MSP Overview" },
        { to: "/queue", label: "Incident Queue" },
        { to: "/approvals", label: "Approvals" },
        { to: "/policies", label: "Client Policies" },
        { to: "/reports", label: "Report Editor" },
        { to: "/portal", label: "Client Portal" },
        { to: "/audit", label: "Audit Log" },
        { to: "/accuracy", label: "Accuracy" },
      ]
    : [
        { to: "/portal", label: "Client Portal" },
        { to: "/queue", label: "Company Incidents" },
        { to: "/reports", label: "Reports" },
        { to: "/audit", label: "Audit Log" },
      ];

  const startMfaSetup = async () => {
    setMfaOpen(true);
    setMfaError(null);
    setRecoveryCodes(null);
    setMfaCode("");
    setMfaLoading(true);
    try {
      const res = await apiRequest<{ secret: string; otpauth_uri: string }>("/auth/mfa/setup", {
        method: "POST",
      });
      setMfaSecret(res.secret);
      setMfaUri(res.otpauth_uri);
    } catch (err) {
      setMfaError(err instanceof Error ? err.message : "Failed to initialize MFA");
    } finally {
      setMfaLoading(false);
    }
  };

  const confirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaError(null);
    setMfaLoading(true);
    try {
      const res = await apiRequest<{ mfa_enabled: boolean; recovery_codes: string[] }>(
        "/auth/mfa/confirm",
        { method: "POST", body: JSON.stringify({ code: mfaCode }) },
      );
      setRecoveryCodes(res.recovery_codes);
      await refreshProfile();
    } catch (err) {
      setMfaError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setMfaLoading(false);
    }
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? "open" : ""}`} aria-label="Primary navigation">
        <div className="brand">
          <div className="inline-controls" style={{ justifyContent: "space-between" }}>
            <span className="brand-title">NightShift SOC</span>
            {menuOpen && (
              <button
                type="button"
                className="btn mobile-menu-btn"
                onClick={() => setMenuOpen(false)}
                aria-label="Close navigation menu"
              >
                Close
              </button>
            )}
          </div>
          <span className="brand-sub">Defensive Multi-Client Operations</span>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="banner" style={{ fontSize: "0.78rem" }}>
          <strong>V1 Safety Mode</strong>
          <div style={{ color: "var(--text-muted)", marginTop: "0.2rem" }}>
            Response actions are simulated. Reports are drafts only.
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="inline-controls">
            <button
              type="button"
              className="btn mobile-menu-btn"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              Menu
            </button>
            <span style={{ fontWeight: 600 }}>{user?.full_name}</span>
            <span className="badge badge-medium">{user?.role}</span>
          </div>

          <div className="topbar-actions">
            <button type="button" className="btn" onClick={toggleTheme}>
              {theme === "dark" ? "Light Mode" : "Dark Mode"}
            </button>
            <button type="button" className="btn" onClick={startMfaSetup}>
              {user?.mfa_enabled ? "MFA Enabled" : "Enable MFA"}
            </button>
            <button type="button" className="btn" onClick={logout}>
              Sign Out
            </button>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>

      {mfaOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="MFA Setup">
          <div className="modal-card form-stack">
            <div className="inline-controls" style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>Multi-Factor Authentication (TOTP)</h2>
              <button type="button" className="btn" onClick={() => setMfaOpen(false)}>
                Close
              </button>
            </div>

            {mfaError && <div className="banner banner-error">{mfaError}</div>}

            {recoveryCodes ? (
              <div className="form-stack">
                <div className="banner">
                  <strong>MFA Enabled.</strong> Save these single-use recovery codes now:
                </div>
                <pre className="mono card" style={{ margin: 0, overflowX: "auto" }}>
                  {recoveryCodes.join("\n")}
                </pre>
              </div>
            ) : (
              <form onSubmit={confirmMfa} className="form-stack">
                {mfaLoading && !mfaSecret ? (
                  <p>Generating TOTP secret...</p>
                ) : (
                  <>
                    <div>
                      <span className="field-label">Authenticator Secret (Base32)</span>
                      <code className="mono">{mfaSecret}</code>
                    </div>
                    {mfaUri && (
                      <div style={{ fontSize: "0.78rem", wordBreak: "break-all" }}>
                        <span className="field-label">Provisioning URI</span>
                        <span className="mono">{mfaUri}</span>
                      </div>
                    )}
                    <div>
                      <label htmlFor="mfa-confirm-code" className="field-label">
                        6-Digit Verification Code
                      </label>
                      <input
                        id="mfa-confirm-code"
                        className="input mono"
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value)}
                        placeholder="123456"
                        required
                      />
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={mfaLoading}>
                      {mfaLoading ? "Confirming..." : "Confirm & Enable MFA"}
                    </button>
                  </>
                )}
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
