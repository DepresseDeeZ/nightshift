import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { apiRequest, CaseSummary, ClientItem } from "@/api/client";
import { Input } from "@/components/ui/input";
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
  SeverityBadge,
  StatusIndicator,
} from "@/components/SecurityWidgets";

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "open", label: "Open" },
  { key: "investigating", label: "Investigating" },
  { key: "needs_human", label: "Needs human" },
  { key: "contained", label: "Contained" },
  { key: "resolved", label: "Resolved" },
  { key: "false_positive", label: "False positive" },
];

export function QueuePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const clientId = searchParams.get("client_id") || "";
  const severity = searchParams.get("severity") || "";
  const status = searchParams.get("status") || "";
  const query = searchParams.get("q") || "";

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value && value !== "all") next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };

  useEffect(() => {
    apiRequest<ClientItem[]>("/clients")
      .then(setClients)
      .catch(() => {});
  }, []);

  const loadQueue = () => {
    setLoading(true);
    setError("");
    const qs = new URLSearchParams();
    if (clientId) qs.set("client_id", clientId);
    if (severity) qs.set("severity", severity);
    if (status) qs.set("status", status);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";

    apiRequest<CaseSummary[]>(`/cases${suffix}`)
      .then(setCases)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load triage queue"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadQueue();
  }, [clientId, severity, status]);

  const clientMap = useMemo(() => {
    const m = new Map<string, ClientItem>();
    clients.forEach((c) => m.set(c.id, c));
    return m;
  }, [clients]);

  const visibleCases = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cases;
    return cases.filter((c) => {
      const clientName = clientMap.get(c.client_id)?.name.toLowerCase() || "";
      return (
        c.title.toLowerCase().includes(q) ||
        c.case_number.toLowerCase().includes(q) ||
        c.rule_code.toLowerCase().includes(q) ||
        (c.primary_actor || "").toLowerCase().includes(q) ||
        clientName.includes(q)
      );
    });
  }, [cases, query, clientMap]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Triage Queue</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {visibleCases.length} case{visibleCases.length === 1 ? "" : "s"} sorted by priority score.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
            value={clientId}
            onChange={(e) => updateParam("client_id", e.target.value)}
            aria-label="Filter by client"
          >
            <option value="">All clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
            value={severity}
            onChange={(e) => updateParam("severity", e.target.value)}
            aria-label="Filter by severity"
          >
            <option value="">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <Input
            type="search"
            placeholder="Filter title, actor, rule..."
            value={query}
            onChange={(e) => updateParam("q", e.target.value)}
            aria-label="Filter visible cases"
            className="w-52 text-xs"
          />
        </div>
      </div>

      <Tabs
        value={status || "all"}
        onValueChange={(val) => updateParam("status", val)}
      >
        <TabsList>
          {STATUS_TABS.map((t) => (
            <TabsTrigger key={t.key} value={t.key}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {error ? <ErrorBanner message={error} onRetry={loadQueue} /> : null}

      {loading ? (
        <div className="rounded-lg border border-border bg-card p-8 text-xs text-muted-foreground">
          Loading triage queue...
        </div>
      ) : visibleCases.length === 0 ? (
        <EmptyState
          title="No cases match these filters"
          description="Clear the active status, severity, or search filters to view all correlated cases."
          actionLabel="Clear filters"
          onAction={() => setSearchParams(new URLSearchParams())}
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Case</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Severity</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>AI</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Last Event</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleCases.map((c) => {
              const tenantName = clientMap.get(c.client_id)?.name || "Client";
              return (
                <TableRow
                  key={c.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/cases/${c.id}`)}
                >
                  <TableCell>
                    <div className="font-medium text-foreground">{c.title}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      {c.case_number} · {c.primary_actor || c.rule_code}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-foreground">{tenantName}</TableCell>
                  <TableCell>
                    <SeverityBadge severity={c.severity} />
                  </TableCell>
                  <TableCell>
                    <StatusIndicator
                      tone={
                        c.status === "needs_human"
                          ? "warning"
                          : c.status === "contained" || c.status === "closed"
                          ? "success"
                          : "neutral"
                      }
                      label={c.status}
                    />
                  </TableCell>
                  <TableCell className="font-mono text-xs">{c.ai_status}</TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">
                    {c.priority_score}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                    {new Date(c.last_event_at).toLocaleString()}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
