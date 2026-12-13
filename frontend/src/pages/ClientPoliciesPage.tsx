import { useEffect, useState } from "react";
import { apiRequest, ClientItem, ClientPolicy } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
  StatusIndicator,
  SuccessBanner,
} from "@/components/SecurityWidgets";

const ACTION_LABELS: Record<ClientPolicy["action_type"], string> = {
  end_sessions: "Revoke Active Sessions",
  block_signin: "Block Account Sign-In",
  disable_mail_rule: "Disable Suspicious Mail Rule",
  isolate_device: "Isolate Endpoint Device",
};

export function ClientPoliciesPage() {
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [policies, setPolicies] = useState<ClientPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    setLoading(true);
    apiRequest<ClientItem[]>("/clients")
      .then((res) => {
        setClients(res);
        if (res.length > 0) setSelectedClientId(res[0].id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load clients"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedClientId) return;
    apiRequest<ClientPolicy[]>(`/clients/${selectedClientId}/policies`)
      .then(setPolicies)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load policies"));
  }, [selectedClientId]);

  const updateMode = async (
    actionType: ClientPolicy["action_type"],
    mode: ClientPolicy["mode"]
  ) => {
    if (!selectedClientId) return;
    setBusyAction(actionType);
    setError("");
    setSuccess("");
    try {
      const updated = await apiRequest<ClientPolicy>(
        `/clients/${selectedClientId}/policies/${actionType}`,
        {
          method: "PATCH",
          body: JSON.stringify({ mode }),
        }
      );
      setPolicies((prev) => prev.map((p) => (p.action_type === actionType ? updated : p)));
      setSuccess(`Updated ${ACTION_LABELS[actionType]} to ${mode}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update policy");
    } finally {
      setBusyAction(null);
    }
  };

  const activeClient = clients.find((c) => c.id === selectedClientId);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Client Containment Policies
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Control which containment actions run automatically, require approval, or stay blocked.
          </p>
        </div>

        <select
          className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
          value={selectedClientId}
          onChange={(e) => setSelectedClientId(e.target.value)}
          aria-label="Select managed client"
        >
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {error ? <ErrorBanner message={error} /> : null}
      {success ? <SuccessBanner message={success} /> : null}

      {activeClient ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <div className="text-sm font-semibold text-foreground">{activeClient.name}</div>
              <div className="text-xs text-muted-foreground">
                {activeClient.industry} · {activeClient.country} ·{" "}
                {activeClient.protected_user_count} protected users
              </div>
            </div>
            {activeClient.nis2_regulated ? (
              <Badge variant="default">NIS2 Regulated</Badge>
            ) : (
              <Badge variant="outline">Standard</Badge>
            )}
          </CardContent>
        </Card>
      ) : null}

      {loading ? (
        <Card>
          <CardContent className="p-8 text-xs text-muted-foreground">
            Loading client policies...
          </CardContent>
        </Card>
      ) : policies.length === 0 ? (
        <EmptyState
          title="No policies found"
          description="Select a managed client above to configure containment rules."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Containment Action</TableHead>
              <TableHead>Current Mode</TableHead>
              <TableHead>Protected Targets</TableHead>
              <TableHead>Updated</TableHead>
              <TableHead>Mode</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {policies.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <div className="font-medium text-foreground">
                    {ACTION_LABELS[p.action_type]}
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {p.action_type}
                  </div>
                </TableCell>
                <TableCell>
                  <StatusIndicator
                    tone={
                      p.mode === "automatic"
                        ? "success"
                        : p.mode === "needs_approval"
                        ? "warning"
                        : "critical"
                    }
                    label={p.mode}
                  />
                </TableCell>
                <TableCell className="max-w-xs font-mono text-[11px] text-muted-foreground break-all">
                  {JSON.stringify(p.protected_targets)}
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                  {new Date(p.updated_at).toLocaleString()}
                </TableCell>
                <TableCell>
                  <select
                    className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
                    value={p.mode}
                    disabled={busyAction === p.action_type}
                    onChange={(e) =>
                      updateMode(p.action_type, e.target.value as ClientPolicy["mode"])
                    }
                    aria-label={`Policy mode for ${p.action_type}`}
                  >
                    <option value="forbidden">forbidden</option>
                    <option value="needs_approval">needs_approval</option>
                    <option value="automatic">automatic</option>
                  </select>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
