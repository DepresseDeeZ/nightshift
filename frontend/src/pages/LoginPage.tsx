import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import {
  NavIcon,
  RadarEmblem,
  StatusDot,
  ThreatGlobeWidget,
} from "../components/SecurityWidgets";

const DEMO_USERS = [
  {
    label: "MSP Admin",
    email: "admin@nightshift.example",
    note: "MFA enabled",
  },
  {
    label: "MSP Tech",
    email: "tech@nightshift.example",
    note: "MFA enabled",
  },
  {
    label: "Mittelbau IT",
    email: "it-lead@mittelbau.example",
    note: "Client portal",
  },
  {
    label: "Mittelbau MD",
    email: "md@mittelbau.example",
    note: "Monthly sign-off",
  },
];

export function LoginPage() {
  const { login, verifyMfa } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [email, setEmail] = useState("admin@nightshift.example");
  const [password, setPassword] = useState("NightShift-Demo-2026!");
  const [challengeToken, setChallengeToken] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await login(email.trim(), password);
      if (res.mfa_required && res.mfa_token) {
        setChallengeToken(res.mfa_token);
      } else {
        navigate("/overview");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const handleMfa = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await verifyMfa(challengeToken, totpCode.trim());
      navigate("/overview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid verification code");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-split">
      <section className="login-hero">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div className="brand-lockup">
            <RadarEmblem size={24} />
            <span className="brand-name" style={{ fontSize: 17 }}>
              NightShift
            </span>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
          >
            <NavIcon name={theme === "dark" ? "sun" : "moon"} size={14} />
            <span>{theme === "dark" ? "Light" : "Dark"}</span>
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <StatusDot tone="emerald" label="24/7 Autonomous Triage · NIS2 Ready" />
          <h1 className="page-title" style={{ fontSize: 34, maxWidth: 460 }}>
            Monochrome precision for overnight MSP security operations.
          </h1>
          <p className="muted" style={{ maxWidth: 460, margin: 0, fontSize: 14 }}>
            Evidence-grounded alert correlation, bounded containment approvals, and
            audit-ready 24h/72h NIS2 reporting across every managed tenant.
          </p>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <ThreatGlobeWidget
            tags={[
              {
                label: "DACH Tenants",
                value: "Online",
                tone: "emerald",
                style: { top: 18, right: 16 },
              },
              {
                label: "Guardrails",
                value: "Active",
                tone: "violet",
                style: { bottom: 22, left: 14 },
              },
            ]}
          />
        </div>
      </section>

      <section className="login-form-pane">
        <div className="login-card">
          <div>
            <h2 className="card-title" style={{ fontSize: 18 }}>
              {challengeToken ? "Two-Factor Verification" : "Sign in to NightShift"}
            </h2>
            <p className="card-subtitle">
              {challengeToken
                ? "Enter the 6-digit TOTP code from your authenticator app."
                : "Use your MSP or client portal credentials to continue."}
            </p>
          </div>

          {error ? <div className="banner error">{error}</div> : null}

          {!challengeToken ? (
            <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="field">
                <label className="field-label" htmlFor="login-email">
                  Work email
                </label>
                <input
                  id="login-email"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="login-password">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? "Signing in..." : "Continue"}
              </button>

              <div style={{ paddingTop: 8, borderTop: "1px solid var(--border-hairline)" }}>
                <div className="nav-group-label" style={{ padding: "0 0 8px" }}>
                  Quick Demo Accounts
                </div>
                <div className="demo-chip-grid">
                  {DEMO_USERS.map((d) => (
                    <button
                      key={d.email}
                      type="button"
                      className="demo-chip"
                      onClick={() => {
                        setEmail(d.email);
                        setPassword("NightShift-Demo-2026!");
                      }}
                    >
                      <span style={{ fontWeight: 600, fontSize: 12 }}>{d.label}</span>
                      <span className="subtle" style={{ fontSize: 11 }}>
                        {d.note}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleMfa} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="field">
                <label className="field-label" htmlFor="login-totp">
                  TOTP Code
                </label>
                <input
                  id="login-totp"
                  className="input mono"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  required
                  autoFocus
                />
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setChallengeToken("");
                    setTotpCode("");
                    setError("");
                  }}
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  disabled={loading}
                >
                  {loading ? "Verifying..." : "Verify TOTP"}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
