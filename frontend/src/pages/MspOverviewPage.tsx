import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest, CaseSummary, MspOverview } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

export function MspOverviewPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<MspOverview | null>(null);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [tab, setTab] = useState<TenantTab>("all");
  const [loading, setLoading] = useState(true);
  const [simRunning, setSimRunning] = useState(false);
  const [simMessage, setSimMessage] = useState("");
  const [error, setError] = useState("");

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
    </div>
  );
}
