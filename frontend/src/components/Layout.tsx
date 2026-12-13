import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  Building2,
  CheckSquare,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  FileText,
  LayoutGrid,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Plug,
  Search,
  Shield,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import { apiRequest, MspOverview } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorBanner, StatusIndicator, SuccessBanner } from "@/components/SecurityWidgets";

interface NavItem {
  to: string;
  label: string;
  group: "Operations" | "Governance" | "Client";
  icon: typeof LayoutGrid;
  end?: boolean;
  badge?: number;
}

const ROUTE_BREADCRUMBS: Array<{ prefix: string; section: string; page: string }> = [
  { prefix: "/queue", section: "Operations", page: "Triage Queue" },
  { prefix: "/cases/", section: "Operations", page: "Case Investigation" },
  { prefix: "/approvals", section: "Operations", page: "Approvals" },
  { prefix: "/policies", section: "Governance", page: "Client Policies" },
  { prefix: "/reports", section: "Governance", page: "NIS2 Reports" },
  { prefix: "/audit", section: "Governance", page: "Audit Log" },
  { prefix: "/accuracy", section: "Governance", page: "AI Accuracy" },
  { prefix: "/connectors", section: "Governance", page: "M365 Connectors" },
  { prefix: "/portal", section: "Client", page: "Client Portal" },
];

export function Layout({ children }: { children: ReactNode }) {
  const { user, isMsp, logout, refreshProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [overview, setOverview] = useState<MspOverview | null>(null);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);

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
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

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
        { to: "/", label: "Overview", group: "Operations", icon: LayoutGrid, end: true },
        {
          to: "/queue",
          label: "Queue",
          group: "Operations",
          icon: ListChecks,
          badge: overview?.open_cases,
        },
        {
          to: "/approvals",
          label: "Approvals",
          group: "Operations",
          icon: CheckSquare,
          badge: overview?.pending_approvals,
        },
        { to: "/policies", label: "Policies", group: "Governance", icon: SlidersHorizontal },
        { to: "/reports", label: "NIS2 Reports", group: "Governance", icon: FileText },
        { to: "/audit", label: "Audit Log", group: "Governance", icon: Clock },
        { to: "/accuracy", label: "AI Accuracy", group: "Governance", icon: Activity },
        { to: "/connectors", label: "M365 Connectors", group: "Governance", icon: Plug },
        { to: "/portal", label: "Client Portal", group: "Client", icon: Building2 },
      ]
    : [
        { to: "/portal", label: "Client Portal", group: "Client", icon: Building2 },
        { to: "/queue", label: "Company Incidents", group: "Client", icon: ListChecks },
        { to: "/reports", label: "Reports", group: "Client", icon: FileText },
        { to: "/audit", label: "Audit Log", group: "Client", icon: Clock },
      ];

  const groups: Array<"Operations" | "Governance" | "Client"> = isMsp
    ? ["Operations", "Governance", "Client"]
    : ["Client"];

  const breadcrumb =
    location.pathname === "/" || location.pathname === "/overview"
      ? { section: "Operations", page: "Overview" }
      : ROUTE_BREADCRUMBS.find((r) => location.pathname.startsWith(r.prefix)) || {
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

  const renderSidebarContent = (isMobile: boolean) => {
    const showText = isMobile || !collapsed;
    return (
      <div className="flex h-full flex-col justify-between">
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between px-2 pt-1">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-card font-mono text-xs font-semibold text-foreground">
                NS
              </div>
              {showText ? (
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold tracking-tight text-foreground">
                    NightShift
                  </div>
                  <div className="truncate font-mono text-[10px] text-muted-foreground">
                    SOC Workspace
                  </div>
                </div>
              ) : null}
            </div>
            {isMobile ? (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close navigation menu"
                onClick={() => {
                  setMobileOpen(false);
                  menuBtnRef.current?.focus();
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>

          <nav aria-label="Primary navigation" className="flex flex-col gap-4">
            {groups.map((grp) => {
              const items = navItems.filter((item) => item.group === grp);
              if (!items.length) return null;
              return (
                <div key={grp} className="flex flex-col gap-1">
                  {showText ? (
                    <div className="px-2.5 pb-1 text-[11px] font-medium text-muted-foreground">
                      {grp}
                    </div>
                  ) : null}
                  {items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        title={collapsed && !isMobile ? item.label : undefined}
                        aria-label={item.label}
                        className={({ isActive }) =>
                          `flex min-h-11 lg:min-h-9 items-center justify-between rounded-md px-2.5 text-sm transition-colors ${
                            isActive
                              ? "border-l-2 border-foreground bg-sidebar-accent font-medium text-foreground"
                              : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
                          }`
                        }
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          {showText ? <span className="truncate">{item.label}</span> : null}
                        </span>
                        {showText && typeof item.badge === "number" ? (
                          <span className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                            {item.badge}
                          </span>
                        ) : null}
                      </NavLink>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-2 border-t border-sidebar-border pt-3">
          <div className={`flex ${showText ? "items-center justify-between gap-1" : "flex-col gap-1"}`}>
            <Button
              variant="ghost"
              size="sm"
              className="min-h-10 lg:min-h-8 justify-start"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              {showText ? <span>{theme === "dark" ? "Light" : "Dark"}</span> : null}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="min-h-10 lg:min-h-8 justify-start"
              onClick={openMfaSetup}
              aria-label={user?.mfa_enabled ? "MFA settings" : "Setup MFA"}
              title={user?.mfa_enabled ? "MFA On" : "Setup MFA"}
            >
              <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
              {showText ? <span>{user?.mfa_enabled ? "MFA On" : "Setup MFA"}</span> : null}
            </Button>
          </div>

          {!isMobile ? (
            <Button
              variant="ghost"
              size="sm"
              className="justify-start"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setCollapsed((v) => !v)}
            >
              {collapsed ? (
                <ChevronsRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <>
                  <ChevronsLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Collapse</span>
                </>
              )}
            </Button>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-3 sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? "w-16" : "w-60"
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => {
              setMobileOpen(false);
              menuBtnRef.current?.focus();
            }}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-64 flex-col border-r border-sidebar-border bg-sidebar p-3">
            {renderSidebarContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              ref={menuBtnRef}
              variant="outline"
              size="sm"
              className="lg:hidden min-h-11 px-3"
              aria-expanded={mobileOpen}
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
              <span>Menu</span>
            </Button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs sm:text-sm truncate">
              <span className="text-muted-foreground hidden sm:inline">{breadcrumb.section}</span>
              <span className="text-muted-foreground hidden sm:inline">/</span>
              <span className="font-medium text-foreground truncate">{breadcrumb.page}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {isMsp ? (
              <form onSubmit={handleSearch} className="relative hidden md:block">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search cases or clients..."
                  aria-label="Search cases or clients"
                  className="h-8 w-52 pl-8 text-xs lg:w-64"
                />
              </form>
            ) : null}

            <div className="hidden sm:flex items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1 text-xs">
              <span className="font-medium text-foreground truncate max-w-[140px]">
                {user?.full_name || user?.email}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">{user?.role}</span>
            </div>

            <Button variant="outline" size="sm" onClick={logout} className="min-h-9">
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>

      {/* MFA Setup Dialog */}
      <Dialog open={mfaOpen} onOpenChange={setMfaOpen}>
        <DialogContent>
          <DialogHeader>
            <div className="flex items-center justify-between gap-2">
              <DialogTitle>Multi-Factor Authentication (TOTP)</DialogTitle>
              <StatusIndicator
                tone={user?.mfa_enabled ? "success" : "warning"}
                label={user?.mfa_enabled ? "Enabled" : "Pending"}
              />
            </div>
            <DialogDescription>
              Required before approving destructive containment actions or exporting NIS2 reports.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 flex flex-col gap-3">
            {mfaError ? <ErrorBanner message={mfaError} /> : null}

            {mfaSecret ? (
              <div className="rounded-md border border-border bg-background p-3 font-mono text-xs text-muted-foreground break-all">
                <div>Secret: {mfaSecret}</div>
                <div className="mt-1">URI: {mfaUri}</div>
              </div>
            ) : null}

            {recoveryCodes.length > 0 ? (
              <div className="flex flex-col gap-3">
                <SuccessBanner message={`MFA enabled. Recovery codes: ${recoveryCodes.join(", ")}`} />
                <div className="flex justify-end">
                  <Button variant="default" onClick={() => setMfaOpen(false)}>
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={confirmMfa} className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="mfa-totp-code">6-digit TOTP code</Label>
                  <Input
                    id="mfa-totp-code"
                    className="font-mono"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="123456"
                    required
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" onClick={() => setMfaOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="default">
                    Verify and Enable
                  </Button>
                </div>
              </form>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
