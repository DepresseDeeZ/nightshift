import { FormEvent, useEffect, useState } from "react";
import {
  apiRequest,
  ClientItem,
  MonthlySummary,
  PortalIncident,
} from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EmptyState,
  ErrorBanner,
  SeverityBadge,
  StatusIndicator,
  SuccessBanner,
} from "@/components/SecurityWidgets";

export function ClientPortalPage() {
  const { user, isMsp } = useAuth();
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [clientId, setClientId] = useState(user?.client_id || "");
  const [incidents, setIncidents] = useState<PortalIncident[]>([]);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [signoffNote, setSignoffNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!isMsp) return;
    apiRequest<ClientItem[]>("/clients")
      .then((res) => {
        setClients(res);
        if (!clientId && res.length > 0) setClientId(res[0].id);
      })
      .catch(() => {});
  }, [isMsp]);

  const loadPortal = async (cid: string) => {
    if (!cid && isMsp) return;
    setLoading(true);
    setError("");
    const qs = cid ? `?client_id=${encodeURIComponent(cid)}` : "";
    try {
      const [incRes, sumRes] = await Promise.all([
        apiRequest<PortalIncident[]>(`/portal/incidents${qs}`),
        apiRequest<MonthlySummary>(`/portal/monthly-summary${qs}`),
      ]);
      setIncidents(incRes);
      setSummary(sumRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load client portal");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (clientId || !isMsp) {
      loadPortal(clientId);
    }
  }, [clientId, isMsp]);

  const handleSignoff = async (e: FormEvent) => {
    e.preventDefault();
    if (!summary) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest("/portal/monthly-summary/sign-off", {
        method: "POST",
        body: JSON.stringify({
          client_id: summary.client_id,
          period_month: summary.period_month,
          note: signoffNote.trim() || "Monthly summary reviewed.",
        }),
      });
      setSignoffNote("");
      setSuccess("Monthly sign-off recorded.");
      await loadPortal(summary.client_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-off failed");
    } finally {
      setBusy(false);
    }
  };

  const canSignOff = user?.role === "client_md" || user?.role === "msp_admin";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {summary ? `${summary.client_name} Portal` : "Client Portal"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Plain-language incident summaries, containment status, and monthly management sign-off.
          </p>
        </div>

        {isMsp && clients.length > 0 ? (
          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            aria-label="Preview client portal"
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {error ? <ErrorBanner message={error} onRetry={() => loadPortal(clientId)} /> : null}
      {success ? <SuccessBanner message={success} /> : null}

      {summary ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Monthly Incidents</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {summary.total_incidents}
                </div>
                <div className="mt-1 font-mono text-xs text-muted-foreground">
                  {summary.period_month}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Critical or High</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {summary.critical_or_high}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">High-impact alerts</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Contained / Resolved</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {summary.contained_or_resolved}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {summary.actions_executed_simulated} containment actions
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">NIS2 Reportable</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {summary.reportable_incidents}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">Tracked notices</div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>Monthly Sign-Off ({summary.period_month})</CardTitle>
                <CardDescription>
                  NIS2 management accountability record for {summary.client_name}.
                </CardDescription>
              </div>
              <StatusIndicator
                tone={summary.signoff ? "success" : "warning"}
                label={summary.signoff ? "Signed Off" : "Pending"}
              />
            </CardHeader>
            <CardContent>
              {summary.signoff ? (
                <SuccessBanner
                  message={`Signed off by ${summary.signoff.signed_off_email} on ${
                    summary.signoff.signed_off_at
                      ? new Date(summary.signoff.signed_off_at).toLocaleString()
                      : "n/a"
                  }${summary.signoff.note ? ` (${summary.signoff.note})` : ""}`}
                />
              ) : canSignOff ? (
                <form onSubmit={handleSignoff} className="flex flex-wrap gap-2">
                  <Input
                    className="flex-1 min-w-[220px]"
                    placeholder="Optional sign-off note..."
                    value={signoffNote}
                    onChange={(e) => setSignoffNote(e.target.value)}
                  />
                  <Button type="submit" variant="default" disabled={busy}>
                    {busy ? "Recording..." : "Sign Off Monthly Summary"}
                  </Button>
                </form>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Only the Managing Director (`client_md`) or MSP Admin can record monthly sign-off.
                </p>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {loading && incidents.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-xs text-muted-foreground">
            Loading client incidents...
          </CardContent>
        </Card>
      ) : incidents.length === 0 ? (
        <EmptyState
          title="No incidents recorded"
          description="No security incidents have been reported for this client yet."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Incident</TableHead>
              <TableHead>Summary</TableHead>
              <TableHead>Severity</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Actions</TableHead>
              <TableHead>Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {incidents.map((inc) => (
              <TableRow key={inc.case_id}>
                <TableCell>
                  <div className="font-medium text-foreground">{inc.title}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {inc.case_number}
                  </div>
                </TableCell>
                <TableCell className="max-w-md text-xs text-muted-foreground">
                  {inc.plain_summary}
                </TableCell>
                <TableCell>
                  <SeverityBadge severity={inc.severity} />
                </TableCell>
                <TableCell>
                  <StatusIndicator
                    tone={
                      inc.status === "contained" || inc.status === "closed"
                        ? "success"
                        : "warning"
                    }
                    label={inc.status}
                  />
                </TableCell>
                <TableCell className="font-mono text-xs tabular-nums">
                  {inc.actions_executed} exec / {inc.actions_pending} pend
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                  {new Date(inc.last_event_at).toLocaleString()}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
