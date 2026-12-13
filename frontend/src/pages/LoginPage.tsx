import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { RadarEmblem, SectionRule } from "../components/SecurityWidgets";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

const DEMO_ACCOUNTS = [
  {
    label: "MSP Admin (MFA)",
    email: "admin@nightshift.example",
    note: "TOTP secret: JBSWY3DPEHPK3PXP",
  },
  {
    label: "MSP Technician (MFA)",
    email: "tech@nightshift.example",
    note: "TOTP secret: JBSWY3DPEHPK3PXQ",
  },
  {
    label: "Mittelbau IT Lead",
    email: "it-lead@mittelbau.example",
    note: "Direct login (client scope)",
  },
  {
    label: "Mittelbau Managing Director",
    email: "md@mittelbau.example",
    note: "Direct login (monthly sign-off)",
  },
  {
    label: "Suedwind IT Lead",
    email: "it-lead@suedwind.example",
    note: "Direct login (client scope)",
  },
];

export function LoginPage() {
  const { login, verifyMfa } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await login(email, password);
      if (res.mfa_required && res.mfa_token) {
        setMfaToken(res.mfa_token);
      } else if (res.user) {
        const isMsp = res.user.role === "msp_admin" || res.user.role === "msp_technician";
        navigate(isMsp ? "/" : "/portal");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaToken) return;
    setError(null);
    setLoading(true);
    try {
      await verifyMfa(mfaToken, mfaCode);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid MFA code");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-split">
        <section className="card login-brand-panel">
          <div className="form-stack">
            <div className="inline-controls" style={{ justifyContent: "space-between" }}>
              <div className="inline-controls" style={{ gap: "0.65rem" }}>
                <RadarEmblem size={40} />
                <div>
                  <div className="brand-title" style={{ fontSize: "1.25rem" }}>
                    NightShift SOC
                  </div>
                  <div className="brand-sub">European MSP Security Operations</div>
                </div>
              </div>
              <span className="badge badge-ok">24/7 Watch</span>
            </div>

            <SectionRule label="Built for Clarity" />

            <h1 style={{ margin: 0, fontSize: "1.55rem", lineHeight: 1.25 }}>
              Every alert investigated with verifiable evidence before you wake up.
            </h1>

            <div className="form-stack" style={{ fontSize: "0.9rem", color: "var(--text-muted)" }}>
              <div>
                <strong style={{ color: "var(--text-primary)" }}>
                  1. Strict Client Separation
                </strong>
                <div>
                  Every company is isolated inside PostgreSQL Row-Level Security so client data
                  never crosses boundaries.
                </div>
              </div>
              <div>
                <strong style={{ color: "var(--text-primary)" }}>
                  2. Evidence-Linked AI Triage
                </strong>
                <div>
                  Read-only investigation agents cite exact event IDs and resist instructions
                  hidden in logs or emails.
                </div>
              </div>
              <div>
                <strong style={{ color: "var(--text-primary)" }}>
                  3. Human Approval & NIS2 Drafts
                </strong>
                <div>
                  Containment actions follow per-client rules, and 24h / 72h / 1-month BSIG drafts
                  stay under human control.
                </div>
              </div>
            </div>
          </div>

          <div className="banner" style={{ fontSize: "0.8rem" }}>
            All V1 containment actions are simulated. Nothing is auto-submitted to regulators.
          </div>
        </section>

        <section className="login-card card form-stack">
          <div className="inline-controls" style={{ justifyContent: "space-between" }}>
            <div>
              <h2 style={{ margin: 0 }}>Sign In</h2>
              <p className="page-subtitle">Access your MSP watch desk or client portal.</p>
            </div>
            <button type="button" className="btn" onClick={toggleTheme}>
              {theme === "dark" ? "Light Mode" : "Dark Mode"}
            </button>
          </div>

          <SectionRule />

          {error && <div className="banner banner-error">{error}</div>}

          {mfaToken ? (
            <form onSubmit={handleMfa} className="form-stack">
              <div className="banner">
                Enter the 6-digit TOTP code from your authenticator app or a recovery code.
              </div>
              <div>
                <label htmlFor="mfa-code" className="field-label">
                  Verification Code
                </label>
                <input
                  id="mfa-code"
                  className="input mono"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="123456"
                  required
                  autoFocus
                />
              </div>
              <div className="inline-controls">
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? "Verifying..." : "Verify & Sign In"}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setMfaToken(null);
                    setMfaCode("");
                    setError(null);
                  }}
                >
                  Back
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="form-stack">
              <div>
                <label htmlFor="login-email" className="field-label">
                  Work Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@nightshift.example"
                  required
                />
              </div>
              <div>
                <label htmlFor="login-password" className="field-label">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>
          )}

          <SectionRule label="Demo Accounts" />

          <details>
            <summary style={{ fontWeight: 600, fontSize: "0.86rem" }}>
              Local Demo Credentials (Dev Only)
            </summary>
            <div className="form-stack" style={{ marginTop: "0.65rem", fontSize: "0.82rem" }}>
              <div>
                Shared demo password: <code className="mono">NightShift-Demo-2026!</code>
              </div>
              {DEMO_ACCOUNTS.map((acc) => (
                <div
                  key={acc.email}
                  className="inline-controls"
                  style={{ justifyContent: "space-between" }}
                >
                  <div>
                    <strong>{acc.label}</strong>
                    <div className="mono" style={{ color: "var(--text-muted)" }}>
                      {acc.email} ({acc.note})
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword("NightShift-Demo-2026!");
                    }}
                  >
                    Fill
                  </button>
                </div>
              ))}
            </div>
          </details>
        </section>
      </div>
    </div>
  );
}
