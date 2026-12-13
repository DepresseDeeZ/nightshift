import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest, CaseSummary, ClientItem, MspOverview } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  EmptyState,
  ErrorBanner,
  OutcomeBar,
  StatusIndicator,
  SuccessBanner,
} from "@/components/SecurityWidgets";

type TenantTab = "all" | "attention" | "nis2";

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export function MspOverviewPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === "msp_admin";

  const [data, setData] = useState<MspOverview | null>(null);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [tab, setTab] = useState<TenantTab>("all");
  const [loading, setLoading] = useState(true);
  const [simRunning, setSimRunning] = useState(false);
  const [simMessage, setSimMessage] = useState("");
  const [error, setError] = useState("");

  const [addOpen, setAddOpen] = useState(false);
  const [clientName, setClientName] = useState("");
  const [clientSlug, setClientSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [industry, setIndustry] = useState("Manufacturing");
  const [country, setCountry] = useState("DE");
  const [protectedUsers, setProtectedUsers] = useState("120");
  const [nis2Regulated, setNis2Regulated] = useState(true);
  const [portalEmail, setPortalEmail] = useState("");
  const [portalName, setPortalName] = useState("");
  const [portalPassword, setPortalPassword] = useState("");
  const [portalRole, setPortalRole] = useState<"client_it_lead" | "client_md">("client_it_lead");
  const [creatingClient, setCreatingClient] = useState(false);
  const [createError, setCreateError] = useState("");

  const loadOverview = async () => {
    setLoading(true);
    setError("");
    try {
      const [res, caseList] = await Promise.all([
        apiRequest<MspOverview>("/metrics/overview"),
        apiRequest<CaseSummary[]>("/cases"),
      ]);
      setData(res);
      setCases(caseList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load operations overview");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const runSimulator = async () => {
    setSimRunning(true);
    setSimMessage("");
    setError("");
    try {
      const runs = await apiRequest<Array<{ run_id: string; case_id: string | null }>>(
        "/simulator/run",
        { method: "POST", body: "{}" }
      );
      const uniqueCases = Array.from(
        new Set(runs.map((r) => r.case_id).filter((id): id is string => Boolean(id)))
      );
      for (const caseId of uniqueCases) {
        await apiRequest(`/cases/${caseId}/investigate`, { method: "POST" });
      }
      setSimMessage(
        `Simulated ${runs.length} scenario${runs.length === 1 ? "" : "s"} and investigated ${uniqueCases.length} case${uniqueCases.length === 1 ? "" : "s"}.`
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Attack simulator failed");
    } finally {
      setSimRunning(false);
    }
  };

  const resetAddForm = () => {
    setClientName("");
    setClientSlug("");
    setSlugTouched(false);
    setIndustry("Manufacturing");
    setCountry("DE");
    setProtectedUsers("120");
    setNis2Regulated(true);
    setPortalEmail("");
    setPortalName("");
    setPortalPassword("");
    setPortalRole("client_it_lead");
    setCreateError("");
  };

  const handleCreateClient = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError("");
    const emailTrim = portalEmail.trim();
    if (emailTrim && portalPassword.length < 12) {
      setCreateError("Client portal password must be at least 12 characters.");
      return;
    }

    setCreatingClient(true);
    try {
      const created = await apiRequest<ClientItem>("/clients", {
        method: "POST",
        body: JSON.stringify({
          name: clientName.trim(),
          slug: clientSlug.trim(),
          industry: industry.trim() || "Manufacturing",
          country: country.trim().toUpperCase() || "DE",
          protected_user_count: Math.max(1, Number.parseInt(protectedUsers, 10) || 100),
          nis2_regulated: nis2Regulated,
        }),
      });

      let userNote = "";
      if (emailTrim && portalPassword) {
        await apiRequest("/users", {
          method: "POST",
          body: JSON.stringify({
            email: emailTrim,
            full_name: portalName.trim() || `${created.name} Lead`,
            password: portalPassword,
            role: portalRole,
            client_id: created.id,
          }),
        });
        userNote = ` and portal user ${emailTrim}`;
      }

      setAddOpen(false);
      resetAddForm();
      setSimMessage(`Created client ${created.name} with 4 default policies${userNote}.`);
      await loadOverview();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Failed to create client");
    } finally {
      setCreatingClient(false);
    }
  };

  const clients = data?.clients || [];
  const attentionCount = clients.filter(
    (c) => c.critical_cases > 0 || c.pending_approvals > 0
  ).length;
  const nis2Count = clients.filter((c) => c.nis2_regulated).length;

  const filteredClients = clients.filter((c) => {
    if (tab === "attention") return c.critical_cases > 0 || c.pending_approvals > 0;
    if (tab === "nis2") return c.nis2_regulated;
    return true;
  });

  const sevCounts = {
    critical: cases.filter((c) => c.severity === "critical").length,
    high: cases.filter((c) => c.severity === "high").length,
    medium: cases.filter((c) => c.severity === "medium").length,
    low: cases.filter((c) => c.severity === "low").length,
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Operations Overview
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data
              ? `${data.total_clients} managed clients, ${data.total_events} OCSF events, ${data.total_investigations} AI investigations.`
              : "Loading client telemetry..."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <Button
              variant="outline"
              onClick={() => {
                resetAddForm();
                setAddOpen(true);
              }}
              className="min-h-10"
            >
              Add Client
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => navigate("/queue")} className="min-h-10">
            Open Queue
          </Button>
          <Button
            variant="default"
            onClick={runSimulator}
            disabled={simRunning}
            className="min-h-10"
          >
            {simRunning ? "Running Simulator..." : "Run Simulator (8 Scenarios)"}
          </Button>
        </div>
      </div>

      {error ? <ErrorBanner message={error} onRetry={loadOverview} /> : null}
      {simMessage ? <SuccessBanner message={simMessage} /> : null}

      {loading && !data ? (
        <Card>
          <CardContent className="p-8 text-xs text-muted-foreground">
            Loading operations overview...
          </CardContent>
        </Card>
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Protected Clients</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {data.total_clients}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">Isolated under RLS</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Open / Active Cases</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {data.open_cases}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {data.total_cases} total cases
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Critical Cases</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {data.critical_cases}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">Highest business impact</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Pending Approvals</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {data.pending_approvals}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">Awaiting human OK</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Needs Human Review</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {data.needs_human_cases}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">Uncertain AI output</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Reportable (NIS2)</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {data.reportable_cases}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">24h/72h clocks active</div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Severity distribution across {cases.length} cases
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Live breakdown by case severity across all managed clients.
                  </p>
                </div>
                <Badge variant="secondary">{data.total_investigations} AI runs</Badge>
              </div>
              <OutcomeBar
                segments={[
                  {
                    label: "Critical",
                    count: sevCounts.critical,
                    barClass: "bg-red-500",
                    dotClass: "bg-red-500",
                  },
                  {
                    label: "High",
                    count: sevCounts.high,
                    barClass: "bg-[#E78A53]",
                    dotClass: "bg-[#E78A53]",
                  },
                  {
                    label: "Medium",
                    count: sevCounts.medium,
                    barClass: "bg-zinc-400",
                    dotClass: "bg-zinc-400",
                  },
                  {
                    label: "Low",
                    count: sevCounts.low,
                    barClass: "bg-emerald-500",
                    dotClass: "bg-emerald-500",
                  },
                ]}
              />
            </CardContent>
          </Card>

          <Tabs value={tab} onValueChange={(v) => setTab(v as TenantTab)}>
            <TabsList>
              <TabsTrigger value="all">All clients ({clients.length})</TabsTrigger>
              <TabsTrigger value="attention">Needs attention ({attentionCount})</TabsTrigger>
              <TabsTrigger value="nis2">NIS2 regulated ({nis2Count})</TabsTrigger>
            </TabsList>
          </Tabs>

          {filteredClients.length === 0 ? (
            <EmptyState
              title="No clients match this filter"
              description="Switch back to All clients or run the attack simulator to generate new telemetry."
              actionLabel="Show all clients"
              onAction={() => setTab("all")}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Client</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead>Compliance</TableHead>
                  <TableHead>Open Cases</TableHead>
                  <TableHead>Critical</TableHead>
                  <TableHead>Approvals</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Views</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredClients.map((c) => (
                  <TableRow
                    key={c.client_id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/queue?client_id=${c.client_id}`)}
                  >
                    <TableCell>
                      <div className="font-medium text-foreground">{c.name}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">{c.slug}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{c.country}</TableCell>
                    <TableCell>
                      {c.nis2_regulated ? (
                        <Badge variant="default">NIS2</Badge>
                      ) : (
                        <Badge variant="outline">Standard</Badge>
                      )}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">{c.open_cases}</TableCell>
                    <TableCell className="font-mono tabular-nums">
                      {c.critical_cases > 0 ? (
                        <Badge variant="critical">{c.critical_cases}</Badge>
                      ) : (
                        "0"
                      )}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">{c.pending_approvals}</TableCell>
                    <TableCell>
                      <StatusIndicator
                        tone={
                          c.critical_cases > 0
                            ? "critical"
                            : c.pending_approvals > 0
                            ? "warning"
                            : "success"
                        }
                        label={
                          c.critical_cases > 0
                            ? "Critical"
                            : c.pending_approvals > 0
                            ? "Review"
                            : "Nominal"
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <div
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(`/queue?client_id=${c.client_id}`)}
                        >
                          Queue
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(`/portal?client_id=${c.client_id}`)}
                        >
                          Portal
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      ) : null}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Managed Client</DialogTitle>
            <DialogDescription>
              Creates an isolated tenant with 4 default needs_approval containment policies.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateClient} className="mt-3 flex flex-col gap-3">
            {createError ? <ErrorBanner message={createError} /> : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="new-client-name">Company Name</Label>
                <Input
                  id="new-client-name"
                  value={clientName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setClientName(val);
                    if (!slugTouched) setClientSlug(toSlug(val));
                  }}
                  placeholder="Nordwerk Robotics GmbH"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="new-client-slug">Tenant Slug</Label>
                <Input
                  id="new-client-slug"
                  className="font-mono"
                  value={clientSlug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setClientSlug(e.target.value);
                  }}
                  pattern="^[a-z0-9-]+$"
                  placeholder="nordwerk-robotics"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="new-client-industry">Industry</Label>
                <Input
                  id="new-client-industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="new-client-country">Country (ISO-2)</Label>
                <Input
                  id="new-client-country"
                  className="font-mono uppercase"
                  value={country}
                  onChange={(e) => setCountry(e.target.value.slice(0, 2))}
                  minLength={2}
                  maxLength={2}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="new-client-users">Protected Users</Label>
                <Input
                  id="new-client-users"
                  type="number"
                  min={1}
                  max={100000}
                  value={protectedUsers}
                  onChange={(e) => setProtectedUsers(e.target.value)}
                  required
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-foreground pt-1">
              <input
                type="checkbox"
                checked={nis2Regulated}
                onChange={(e) => setNis2Regulated(e.target.checked)}
              />
              NIS2 regulated entity (enables 24h and 72h reporting clocks)
            </label>

            <div className="border-t border-border pt-3 mt-1">
              <div className="text-xs font-medium text-muted-foreground mb-2">
                Optional Initial Client Portal User
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="new-portal-email">Portal Email</Label>
                  <Input
                    id="new-portal-email"
                    type="email"
                    value={portalEmail}
                    onChange={(e) => setPortalEmail(e.target.value)}
                    placeholder="it-lead@nordwerk.example"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="new-portal-name">Full Name</Label>
                  <Input
                    id="new-portal-name"
                    value={portalName}
                    onChange={(e) => setPortalName(e.target.value)}
                    placeholder="Lukas Weber"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="new-portal-password">Initial Password (min 12 chars)</Label>
                  <Input
                    id="new-portal-password"
                    type="password"
                    value={portalPassword}
                    onChange={(e) => setPortalPassword(e.target.value)}
                    placeholder="Min 12 characters"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="new-portal-role">Portal Role</Label>
                  <select
                    id="new-portal-role"
                    className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
                    value={portalRole}
                    onChange={(e) =>
                      setPortalRole(e.target.value as "client_it_lead" | "client_md")
                    }
                  >
                    <option value="client_it_lead">Client IT Lead</option>
                    <option value="client_md">Client Managing Director</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <Button variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="default" disabled={creatingClient}>
                {creatingClient ? "Creating..." : "Create Client"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
