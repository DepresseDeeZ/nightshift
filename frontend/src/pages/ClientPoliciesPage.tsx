import { useEffect, useState } from "react";
import { apiRequest, ClientItem, ClientPolicy } from "../api/client";
import { SectionRule } from "../components/SecurityWidgets";
import { useAuth } from "../context/AuthContext";

export function ClientPoliciesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "msp_admin";

  const [clients, setClients] = useState<ClientItem[]>([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [policies, setPolicies] = useState<ClientPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const init = async () => {
      try {
        const cls = await apiRequest<ClientItem[]>("/clients");
        setClients(cls);
        if (cls.length > 0) setSelectedClientId(cls[0].id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load clients");
      } finally {
        setLoading(false);
      }
    };
    void init();
  }, []);

  useEffect(() => {
    if (!selectedClientId) return;
    setLoading(true);
    setError(null);
    void apiRequest<ClientPolicy[]>(`/clients/${selectedClientId}/policies`)
      .then(setPolicies)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load policies"))
      .finally(() => setLoading(false));
  }, [selectedClientId]);

  const updateMode = async (
    actionType: ClientPolicy["action_type"],
    mode: ClientPolicy["mode"],
  ) => {
    setError(null);
    setSavedNotice(null);
    try {
      const updated = await apiRequest<ClientPolicy>(
        `/clients/${selectedClientId}/policies/${actionType}`,
        { method: "PATCH", body: JSON.stringify({ mode }) },
      );
      setPolicies((prev) => prev.map((p) => (p.action_type === actionType ? updated : p)));
      setSavedNotice(`Updated ${actionType} to ${mode}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Policy update failed");
    }
  };

  return (
    <div className="form-stack">
      <div className="page-header">
        <div>
          <h1>Client Response Policies</h1>
          <p className="page-subtitle">
            Set autonomy per client and per containment action. Protected VIP accounts automatically
            downgrade from automatic to human approval.
          </p>
        </div>
        <select
          aria-label="Select client"
          className="select"
          style={{ width: "280px" }}
          value={selectedClientId}
          onChange={(e) => setSelectedClientId(e.target.value)}
        >
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {!isAdmin && (
        <div className="banner">
          Read-only view: only <span className="mono">msp_admin</span> can modify client policies.
        </div>
      )}
      {savedNotice && <div className="banner">{savedNotice}</div>}
      {error && <div className="banner banner-error">{error}</div>}

      <SectionRule label="Action Autonomy Matrix" />

      <section className="card">
        {loading ? (
          <p>Loading policies...</p>
        ) : policies.length === 0 ? (
          <p>No policies found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Current Mode</th>
                  <th>Protected Targets</th>
                  <th>Change Policy</th>
                </tr>
              </thead>
              <tbody>
                {policies.map((p) => (
                  <tr key={p.id}>
                    <td className="mono">{p.action_type}</td>
                    <td>
                      <span
                        className={`badge ${
                          p.mode === "forbidden"
                            ? "badge-blocked"
                            : p.mode === "automatic"
                              ? "badge-ok"
                              : "badge-pending"
                        }`}
                      >
                        {p.mode}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: "0.8rem" }}>
                      {JSON.stringify(p.protected_targets)}
                    </td>
                    <td>
                      <select
                        aria-label={`Policy mode for ${p.action_type}`}
                        className="select"
                        style={{ width: "180px" }}
                        value={p.mode}
                        disabled={!isAdmin}
                        onChange={(e) =>
                          void updateMode(
                            p.action_type,
                            e.target.value as ClientPolicy["mode"],
                          )
                        }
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
        )}
      </section>
    </div>
  );
}
