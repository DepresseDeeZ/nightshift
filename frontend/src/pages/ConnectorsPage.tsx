import { FormEvent, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  apiRequest,
  ClientItem,
  ConnectorItem,
  ConnectorSyncResult,
  ConnectorTestResult,
} from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  EmptyState,
  ErrorBanner,
  StatusIndicator,
  SuccessBanner,
} from "@/components/SecurityWidgets";

export function ConnectorsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === "msp_admin";

  const [connectors, setConnectors] = useState<ConnectorItem[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [addOpen, setAddOpen] = useState(false);
  const [clientId, setClientId] = useState("");
  const [displayName, setDisplayName] = useState("Microsoft 365 & Defender (Read-Only)");
  const [mode, setMode] = useState<"dry_run" | "live">("dry_run");
  const [tenantId, setTenantId] = useState("");
  const [azureClientId, setAzureClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [connRes, clientRes] = await Promise.all([
        apiRequest<ConnectorItem[]>("/connectors"),
        apiRequest<ClientItem[]>("/clients"),
      ]);
      setConnectors(connRes);
      setClients(clientRes);
      if (!clientId && clientRes.length > 0) {
        setClientId(clientRes[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load connectors");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const clientMap = useMemo(() => {
    const m = new Map<string, ClientItem>();
    clients.forEach((c) => m.set(c.id, c));
    return m;
  }, [clients]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError("");
    if (mode === "live" && !clientSecret.trim()) {
      setCreateError("Client secret is required when mode is live.");
      return;
    }
    setCreating(true);
    try {
      const created = await apiRequest<ConnectorItem>("/connectors", {
        method: "POST",
        body: JSON.stringify({
          client_id: clientId,
          provider: "microsoft_graph",
          display_name: displayName.trim(),
          mode,
          tenant_id: tenantId.trim(),
          azure_client_id: azureClientId.trim(),
          client_secret: clientSecret.trim() || null,
          enabled,
        }),
      });
      setAddOpen(false);
      setTenantId("");
      setAzureClientId("");
      setClientSecret("");
      setSuccess(`Added ${created.display_name} in ${created.mode} mode.`);
      await loadData();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Failed to create connector");
    } finally {
      setCreating(false);
    }
  };

  const handleTest = async (conn: ConnectorItem) => {
    setBusyId(conn.id);
    setError("");
    setSuccess("");
    try {
      const res = await apiRequest<ConnectorTestResult>(`/connectors/${conn.id}/test`, {
        method: "POST",
      });
      if (res.ok) {
        setSuccess(
          `${conn.display_name}: ${res.message} (${Object.entries(res.endpoints)
            .map(([k, v]) => `${k}: ${v}`)
            .join(", ")})`
        );
      } else {
        setError(`${conn.display_name}: ${res.message}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection test failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleSync = async (conn: ConnectorItem) => {
    setBusyId(conn.id);
    setError("");
    setSuccess("");
    try {
      const res = await apiRequest<ConnectorSyncResult>(`/connectors/${conn.id}/sync`, {
        method: "POST",
        body: JSON.stringify({ auto_investigate: true }),
      });
      setSuccess(
        `Synced ${conn.display_name} (${res.mode}): fetched ${res.fetched_count}, ingested ${res.ingested_count} new (${res.duplicate_count} duplicates), correlated ${res.case_ids.length} cases, investigated ${res.investigated_case_ids.length}.`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
      await loadData();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (conn: ConnectorItem) => {
    setBusyId(conn.id);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/connectors/${conn.id}`, { method: "DELETE" });
      setSuccess(`Deleted connector ${conn.display_name}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete connector");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            M365 & Defender Connectors
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Read-only Microsoft Graph v1.0 integration for Entra ID sign-ins, directory audits, and Defender alerts.
          </p>
        </div>
        {isAdmin ? (
          <Button
            variant="default"
            onClick={() => {
              setCreateError("");
              setAddOpen(true);
            }}
            className="min-h-10"
          >
            Add Connector
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Least-Privileged Read-Only Permissions</CardTitle>
          <CardDescription>
            This connector performs GET requests only and never writes to Microsoft 365 or Entra ID.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="outline">SecurityAlert.Read.All</Badge>
          <Badge variant="outline">AuditLog.Read.All</Badge>
          <span className="text-muted-foreground">
            Use Dry Run mode to test the full OCSF correlation and AI triage pipeline with zero Azure credentials.
          </span>
        </CardContent>
      </Card>

      {error ? <ErrorBanner message={error} onRetry={loadData} /> : null}
      {success ? <SuccessBanner message={success} /> : null}

      {loading ? (
        <Card>
          <CardContent className="p-8 text-xs text-muted-foreground">
            Loading connectors...
          </CardContent>
        </Card>
      ) : connectors.length === 0 ? (
        <EmptyState
          title="No M365 connectors configured"
          description="Add a read-only Microsoft Graph connector in Dry Run or Live mode to pull Entra ID and Defender alerts."
          actionLabel={isAdmin ? "Add Connector" : undefined}
          onAction={isAdmin ? () => setAddOpen(true) : undefined}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {connectors.map((conn) => {
            const clientName = clientMap.get(conn.client_id)?.name || conn.client_id;
            return (
              <Card key={conn.id}>
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle>
                      {conn.display_name} · <span className="text-muted-foreground">{clientName}</span>
                    </CardTitle>
                    <CardDescription className="font-mono">
                      Tenant: {conn.tenant_id} · App: {conn.azure_client_id}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={conn.mode === "live" ? "high" : "secondary"}>
                      {conn.mode === "live" ? "Live" : "Dry Run"}
                    </Badge>
                    {conn.has_client_secret ? (
                      <Badge variant="success">Secret encrypted</Badge>
                    ) : (
                      <Badge variant="outline">No secret</Badge>
                    )}
                    <StatusIndicator
                      tone={
                        conn.last_sync_status === "ok"
                          ? "success"
                          : conn.last_sync_status === "error"
                          ? "critical"
                          : "neutral"
                      }
                      label={conn.last_sync_status}
                    />
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground font-mono">
                    <span>Ingested: {conn.total_events_ingested}</span>
                    <span>
                      Last sync:{" "}
                      {conn.last_synced_at
                        ? new Date(conn.last_synced_at).toLocaleString()
                        : "Never"}
                    </span>
                    <span>Scopes: {conn.scopes.join(", ")}</span>
                  </div>
                  {conn.last_sync_error ? (
                    <div className="text-xs text-red-600 dark:text-red-400">
                      Last error: {conn.last_sync_error}
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === conn.id}
                      onClick={() => void handleTest(conn)}
                    >
                      Test Connection
                    </Button>
                    <Button
                      size="sm"
                      variant="default"
                      disabled={busyId === conn.id || !conn.enabled}
                      onClick={() => void handleSync(conn)}
                    >
                      {busyId === conn.id ? "Working..." : "Sync Now"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate(`/queue?client_id=${conn.client_id}`)}
                    >
                      Open Queue
                    </Button>
                    {isAdmin ? (
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busyId === conn.id}
                        onClick={() => void handleDelete(conn)}
                      >
                        Delete
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Microsoft Graph Connector</DialogTitle>
            <DialogDescription>
              Connect a client tenant using Dry Run fixtures or live Entra ID App Registration credentials.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="mt-3 flex flex-col gap-3">
            {createError ? <ErrorBanner message={createError} /> : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="conn-client">Client Tenant</Label>
              <select
                id="conn-client"
                className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                required
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="conn-name">Display Name</Label>
                <Input
                  id="conn-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="conn-mode">Mode</Label>
                <select
                  id="conn-mode"
                  className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as "dry_run" | "live")}
                >
                  <option value="dry_run">Dry Run (Graph v1.0 fixture)</option>
                  <option value="live">Live (Azure Entra App)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="conn-tenant">Entra Tenant ID</Label>
                <Input
                  id="conn-tenant"
                  className="font-mono"
                  value={tenantId}
                  onChange={(e) => setTenantId(e.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="conn-app">App (Client) ID</Label>
                <Input
                  id="conn-app"
                  className="font-mono"
                  value={azureClientId}
                  onChange={(e) => setAzureClientId(e.target.value)}
                  placeholder="11111111-1111-1111-1111-111111111111"
                  required
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="conn-secret">
                Client Secret {mode === "live" ? "(Required for Live)" : "(Optional in Dry Run)"}
              </Label>
              <Input
                id="conn-secret"
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder="Encrypted at rest via Fernet"
                required={mode === "live"}
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              Connector enabled
            </label>

            <div className="flex justify-end gap-2 pt-3">
              <Button variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="default" disabled={creating}>
                {creating ? "Saving..." : "Save Connector"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
