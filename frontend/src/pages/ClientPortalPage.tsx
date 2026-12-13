import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  apiRequest,
  ClientItem,
  MonthlySummary,
  PortalIncident,
} from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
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
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialClientId = searchParams.get("client_id") || user?.client_id || "";

  const [clients, setClients] = useState<ClientItem[]>([]);
  const [clientId, setClientId] = useState(initialClientId);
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
      void loadPortal(clientId);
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
  const resolutionRate = summary
    ? summary.total_incidents > 0
      ? Math.round((summary.contained_or_resolved / summary.total_incidents) * 100)
      : 100
    : 0;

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
            onChange={(e) => {
              const next = e.target.value;
              setClientId(next);
              setSearchParams(next ? { client_id: next } : {});
            }}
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

      {error ? <ErrorBanner message={error} onRetry={() => void loadPortal(clientId)} /> : null}
      {success ? <SuccessBanner message={success} /> : null}

      {summary ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Handled Rate</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {resolutionRate}%
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {summary.contained_or_resolved} of {summary.total_incidents}
                </div>
              </CardContent>
            </Card>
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
                <div className="text-xs text-muted-foreground">Actions (Simulated)</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {summary.actions_executed_simulated}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">Containment executed</div>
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
                label={summary.signoff ? "Signed Off" : "Pending MD Sign-off"}
              />
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {summary.signoff ? (
                <SuccessBanner
                  message={`Signed off by ${summary.signoff.signed_off_email} on ${
                    summary.signoff.signed_off_at
                      ? new Date(summary.signoff.signed_off_at).toLocaleString()
                      : "n/a"
                  }${summary.signoff.note ? ` (${summary.signoff.note})` : ""}`}
                />
              ) : null}

              {canSignOff ? (
                <form onSubmit={handleSignoff} className="flex flex-wrap gap-2">
                  <Input
                    className="flex-1 min-w-[220px]"
                    placeholder="Executive oversight note (optional)"
                    value={signoffNote}
                    onChange={(e) => setSignoffNote(e.target.value)}
                  />
                  <Button type="submit" variant="default" disabled={busy}>
                    {busy
                      ? "Recording..."
                      : summary.signoff
                      ? "Update MD Sign-Off"
                      : "Sign Off Monthly Summary"}
                  </Button>
                </form>
              ) : !summary.signoff ? (
                <p className="text-xs text-muted-foreground">
                  Only the Managing Director (`client_md`) or MSP Admin can record monthly sign-off.
                </p>
              ) : null}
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
              <TableHead>Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {incidents.map((inc) => (
              <TableRow key={inc.case_id}>
                <TableCell>
                  <div className="font-medium text-foreground">{inc.title}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {inc.case_number}
                    </span>
                    {inc.is_potentially_reportable ? (
                      <Badge variant="high">Reportable</Badge>
                    ) : null}
                    {inc.gdpr_possible_breach ? (
                      <Badge variant="critical">GDPR</Badge>
                    ) : null}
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
                      inc.status === "contained" ||
                      inc.status === "closed" ||
                      inc.status === "resolved"
                        ? "success"
                        : "warning"
                    }
                    label={inc.status}
                  />
                </TableCell>
                <TableCell className="font-mono text-xs tabular-nums">
                  {inc.actions_executed} exec / {inc.actions_pending} pend
                </TableCell>
                <TableCell>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/cases/${inc.case_id}`)}
                  >
                    Inspect Details
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
