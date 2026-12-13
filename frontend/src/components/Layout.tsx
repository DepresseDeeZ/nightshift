import { FormEvent, ReactNode, useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { apiRequest, MspOverview } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import {
  ClientAvatar,
  NavIcon,
  NavIconName,
  RadarEmblem,
  ScrollProgressBar,
  StatusDot,
} from "./SecurityWidgets";

interface NavItem {
  to: string;
  label: string;
  icon: NavIconName;
  group: "OPERATIONS" | "GOVERNANCE" | "CLIENT";
  badge?: number;
}

const ROUTE_BREADCRUMBS: Array<{ prefix: string; section: string; page: string }> = [
  { prefix: "/overview", section: "Operations", page: "Overview" },
  { prefix: "/queue", section: "Operations", page: "Triage Queue" },
  { prefix: "/cases/", section: "Operations", page: "Case Investigation" },
  { prefix: "/approvals", section: "Operations", page: "Approvals" },
  { prefix: "/policies", section: "Governance", page: "Tenant Policies" },
  { prefix: "/reports", section: "Governance", page: "NIS2 Reports" },
  { prefix: "/audit", section: "Governance", page: "Audit Log" },
  { prefix: "/accuracy", section: "Governance", page: "AI Accuracy" },
  { prefix: "/portal", section: "Client", page: "Client Portal" },
];

export function Layout({ children }: { children: ReactNode }) {
  const { user, isMsp, logout, refreshProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [overview, setOverview] = useState<MspOverview | null>(null);

  const [mfaOpen, setMfaOpen] = useState(false);
  const [mfaSecret, setMfaSecret] = useState("");
  const [mfaUri, setMfaUri] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaError, setMfaError] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isMsp) return;
    let active = true;
    apiRequest<MspOverview>("/metrics/overview")
      .then((res) => {
        if (active) setOverview(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isMsp, location.pathname]);

  const navItems: NavItem[] = isMsp
    ? [
        { to: "/overview", label: "Overview", icon: "overview", group: "OPERATIONS" },
        {
          to: "/queue",
          label: "Triage Queue",
          icon: "queue",
          group: "OPERATIONS",
          badge: overview?.open_cases,
        },
        {
          to: "/approvals",
          label: "Approvals",
          icon: "approvals",
          group: "OPERATIONS",
          badge: overview?.pending_approvals,
        },
        { to: "/policies", label: "Policies", icon: "policies", group: "GOVERNANCE" },
        { to: "/reports", label: "NIS2 Reports", icon: "reports", group: "GOVERNANCE" },
        { to: "/audit", label: "Audit Log", icon: "audit", group: "GOVERNANCE" },
        { to: "/accuracy", label: "AI Accuracy", icon: "accuracy", group: "GOVERNANCE" },
        { to: "/portal", label: "Client Portal", icon: "portal", group: "CLIENT" },
      ]
    : [{ to: "/portal", label: "Client Portal", icon: "portal", group: "CLIENT" }];

  const breadcrumb =
    ROUTE_BREADCRUMBS.find((r) => location.pathname.startsWith(r.prefix)) || {
      section: "NightShift",
      page: "Workspace",
    };

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    navigate(`/queue?q=${encodeURIComponent(q)}`);
  };

  const openMfaSetup = async () => {
    setMfaError("");
    setRecoveryCodes([]);
    setMfaCode("");
    setMfaOpen(true);
    try {
      const res = await apiRequest<{ secret: string; otpauth_uri: string }>(
        "/auth/mfa/setup",
        { method: "POST" }
      );
      setMfaSecret(res.secret);
      setMfaUri(res.otpauth_uri);
    } catch (err) {
      setMfaError(err instanceof Error ? err.message : "Failed to initialize MFA");
    }
  };

  const confirmMfa = async (e: FormEvent) => {
    e.preventDefault();
    setMfaError("");
    try {
      const res = await apiRequest<{ mfa_enabled: boolean; recovery_codes: string[] }>(
        "/auth/mfa/confirm",
        {
          method: "POST",
          body: JSON.stringify({ code: mfaCode.trim() }),
        }
      );
      setRecoveryCodes(res.recovery_codes);
      await refreshProfile();
    } catch (err) {
      setMfaError(err instanceof Error ? err.message : "Invalid TOTP code");
    }
  };

  const groups: Array<"OPERATIONS" | "GOVERNANCE" | "CLIENT"> = isMsp
    ? ["OPERATIONS", "GOVERNANCE", "CLIENT"]
    : ["CLIENT"];

  return (
    <div className="app-shell">
      <ScrollProgressBar />
      {mobileOpen ? (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <aside className={`sidebar ${mobileOpen ? "open" : ""}`} aria-label="Primary navigation">
        <div className="sidebar-top">
          <div className="brand-row">
            <div className="brand-lockup">
              <RadarEmblem size={22} />
              <span className="brand-name">NightShift</span>
            </div>
            <span className="brand-env">SOC v1</span>
          </div>

          {groups.map((grp) => {
            const items = navItems.filter((item) => item.group === grp);
            if (!items.length) return null;
            return (
              <div className="nav-group" key={grp}>
                <div className="nav-group-label">{grp}</div>
                {items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                  >
                    <span className="nav-item-left">
                      <NavIcon name={item.icon} />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === "number" ? (
                      <span className="nav-count-pill">{item.badge}</span>
                    ) : null}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </div>

        <div className="sidebar-bottom">
          {isMsp && overview ? (
            <div className="sidebar-guardrail-card">
              <div className="avatar-stack">
                {overview.clients.slice(0, 4).map((c) => (
                  <ClientAvatar key={c.client_id} name={c.name} />
                ))}
                {overview.clients.length > 4 ? (
                  <span className="avatar-more-pill">+{overview.clients.length - 4}</span>
                ) : null}
              </div>
              <div className="guardrail-title">Managed Guardrails</div>
              <div className="guardrail-sub">
                {overview.total_clients} active tenants · {overview.needs_human_cases} needs human
              </div>
              <div className="guardrail-bar-track">
                <div
                  className="guardrail-bar-fill"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(18, Math.round((overview.total_investigations / Math.max(1, overview.total_cases)) * 100))
                    )}%`,
                  }}
                />
              </div>
            </div>
          ) : null}

          <div className="sidebar-footer-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={toggleTheme}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              <NavIcon name={theme === "dark" ? "sun" : "moon"} size={14} />
              <span>{theme === "dark" ? "Light" : "Dark"}</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={openMfaSetup}
            >
              <NavIcon name="shield" size={14} />
              <span>{user?.mfa_enabled ? "MFA On" : "Setup MFA"}</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              <NavIcon name="menu" size={16} />
            </button>

            <nav className="breadcrumb" aria-label="Breadcrumb">
              <span className="breadcrumb-section">{breadcrumb.section}</span>
              <span className="breadcrumb-sep">/</span>
              <span className="breadcrumb-current">{breadcrumb.page}</span>
            </nav>
          </div>

          <div className="topbar-right">
            {isMsp ? (
              <form className="topbar-search" onSubmit={handleSearch}>
                <span className="topbar-search-icon">
                  <NavIcon name="search" size={14} />
                </span>
                <input
                  type="search"
                  className="topbar-search-input"
                  placeholder="Search cases, tenants..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  aria-label="Search cases or tenants"
                />
              </form>
            ) : null}

            <div className="user-pill">
              <ClientAvatar name={user?.full_name || user?.email || "NS"} tone="emerald" />
              <span>{user?.full_name || user?.email}</span>
              <span className="user-role-tag">{user?.role}</span>
            </div>

            <button type="button" className="btn btn-sm" onClick={logout}>
              Sign out
            </button>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>

      {mfaOpen ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mfa-modal-title"
        >
          <div className="modal-card">
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div>
                <h2 id="mfa-modal-title" className="card-title">
                  Multi-Factor Authentication (TOTP)
                </h2>
                <p className="card-subtitle">
                  Required for destructive containment approvals and NIS2 exports.
                </p>
              </div>
              <StatusDot
                tone={user?.mfa_enabled ? "emerald" : "amber"}
                label={user?.mfa_enabled ? "Enabled" : "Pending"}
              />
            </div>

            {mfaError ? <div className="banner error">{mfaError}</div> : null}

            {mfaSecret ? (
              <div className="code-block">
                <div>Secret: {mfaSecret}</div>
                <div style={{ marginTop: 4 }}>URI: {mfaUri}</div>
              </div>
            ) : null}

            {recoveryCodes.length > 0 ? (
              <div className="banner success">
                <div>
                  <strong>MFA verified.</strong> Save recovery codes:{" "}
                  <span className="mono">{recoveryCodes.join(", ")}</span>
                </div>
              </div>
            ) : (
              <form onSubmit={confirmMfa} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="field">
                  <label className="field-label" htmlFor="mfa-totp-code">
                    6-digit TOTP code
                  </label>
                  <input
                    id="mfa-totp-code"
                    className="input mono"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="123456"
                    required
                  />
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                  <button type="button" className="btn" onClick={() => setMfaOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Verify and Enable
                  </button>
                </div>
              </form>
            )}

            {recoveryCodes.length > 0 ? (
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-primary" onClick={() => setMfaOpen(false)}>
                  Done
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
