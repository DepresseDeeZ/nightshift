import { useEffect, useState } from "react";
import { apiRequest, ClientItem, ClientPolicy } from "../api/client";
import { Layout } from "../components/Layout";
import { ClientAvatar, StatusDot } from "../components/SecurityWidgets";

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
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    apiRequest<ClientItem[]>("/clients")
      .then((res) => {
        setClients(res);
        if (res.length > 0) setSelectedClientId(res[0].id);
      })
      .catch((err) =>
        setBanner({
          kind: "error",
          text: err instanceof Error ? err.message : "Failed to load clients",
        })
      );
  }, []);

  useEffect(() => {
    if (!selectedClientId) return;
    apiRequest<ClientPolicy[]>(`/clients/${selectedClientId}/policies`)
      .then(setPolicies)
      .catch((err) =>
        setBanner({
          kind: "error",
          text: err instanceof Error ? err.message : "Failed to load policies",
        })
      );
  }, [selectedClientId]);

  const updateMode = async (
    actionType: ClientPolicy["action_type"],
    mode: ClientPolicy["mode"]
  ) => {
    if (!selectedClientId) return;
    setBusyAction(actionType);
    setBanner(null);
    try {
      const updated = await apiRequest<ClientPolicy>(
        `/clients/${selectedClientId}/policies/${actionType}`,
        {
          method: "PATCH",
          body: JSON.stringify({ mode }),
        }
      );
      setPolicies((prev) =>
        prev.map((p) => (p.action_type === actionType ? updated : p))
      );
      setBanner({
        kind: "success",
        text: `Updated ${ACTION_LABELS[actionType]} to ${mode}.`,
      });
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to update policy",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const activeClient = clients.find((c) => c.id === selectedClientId);

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">Tenant Containment Policies</h1>
          <p className="page-subtitle">
            Per-tenant execution guardrails controlling automatic vs approval-gated actions.
          </p>
        </div>
        <div className="page-actions">
          <select
            className="select"
            value={selectedClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
            aria-label="Select managed tenant"
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {banner ? <div className={`banner ${banner.kind}`}>{banner.text}</div> : null}

      {activeClient ? (
        <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <ClientAvatar name={activeClient.name} />
            <div>
              <div style={{ fontWeight: 600 }}>{activeClient.name}</div>
              <div className="subtle" style={{ fontSize: 12 }}>
                {activeClient.industry} · {activeClient.country} ·{" "}
                {activeClient.protected_user_count} protected users
              </div>
            </div>
          </div>
          {activeClient.nis2_regulated ? (
            <span className="badge violet">NIS2 Regulated</span>
          ) : (
            <span className="badge">Standard</span>
          )}
        </div>
      ) : null}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Containment Action</th>
              <th>Current Mode</th>
              <th>Updated</th>
              <th>Policy Control</th>
            </tr>
          </thead>
          <tbody>
            {policies.map((p) => (
              <tr key={p.id}>
                <td>
                  <div style={{ fontWeight: 600 }}>{ACTION_LABELS[p.action_type]}</div>
                  <div className="mono subtle" style={{ fontSize: 11 }}>
                    {p.action_type}
                  </div>
                </td>
                <td>
                  <StatusDot
                    tone={
                      p.mode === "automatic"
                        ? "emerald"
                        : p.mode === "needs_approval"
                        ? "amber"
                        : "red"
                    }
                    label={p.mode}
                  />
                </td>
                <td className="mono subtle" style={{ fontSize: 12 }}>
                  {new Date(p.updated_at).toLocaleString()}
                </td>
                <td>
                  <select
                    className="select"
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
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}
