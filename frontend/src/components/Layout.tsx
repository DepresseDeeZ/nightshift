import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { NavIcon, NavIconName, RadarEmblem, ScrollProgressBar } from "./SecurityWidgets";

interface NavItem {
  to: string;
  label: string;
  icon: NavIconName;
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, isMsp, logout, refreshProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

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
        { to: "/", label: "MSP Overview", icon: "overview" },
        { to: "/queue", label: "Incident Queue", icon: "queue" },
        { to: "/approvals", label: "Approvals", icon: "approvals" },
        { to: "/policies", label: "Client Policies", icon: "policies" },
        { to: "/reports", label: "Report Editor", icon: "reports" },
        { to: "/portal", label: "Client Portal", icon: "portal" },
        { to: "/audit", label: "Audit Log", icon: "audit" },
        { to: "/accuracy", label: "Accuracy", icon: "accuracy" },
      ]
    : [
        { to: "/portal", label: "Client Portal", icon: "portal" },
        { to: "/queue", label: "Company Incidents", icon: "queue" },
        { to: "/reports", label: "Reports", icon: "reports" },
        { to: "/audit", label: "Audit Log", icon: "audit" },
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
      <ScrollProgressBar />

      <aside className={`sidebar ${menuOpen ? "open" : ""}`} aria-label="Primary navigation">
        <div className="brand">
          <div className="brand-row">
            <div className="inline-controls" style={{ gap: "0.5rem" }}>
              <RadarEmblem size={30} />
              <span className="brand-title">NightShift SOC</span>
            </div>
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
          <span className="brand-sub">Multi-Client Security Watch Desk</span>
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
              <NavIcon name={item.icon} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="banner" style={{ fontSize: "0.78rem" }}>
          <div className="inline-controls" style={{ gap: "0.45rem" }}>
            <span className="live-dot" aria-hidden="true" />
            <strong>V1 Guardrails Active</strong>
          </div>
          <div style={{ color: "var(--text-muted)", marginTop: "0.25rem" }}>
            AI is strictly read-only. Containment actions are simulated and require policy approval.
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
