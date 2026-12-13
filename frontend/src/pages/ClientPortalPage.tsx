import { FormEvent, useEffect, useState } from "react";
import {
  apiRequest,
  ClientItem,
  MonthlySummary,
  PortalIncident,
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { Layout } from "../components/Layout";
import {
  KpiCell,
  KpiStrip,
  SectionRule,
  StatusDot,
} from "../components/SecurityWidgets";

export function ClientPortalPage() {
  const { user, isMsp } = useAuth();
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [clientId, setClientId] = useState(user?.client_id || "");
  const [incidents, setIncidents] = useState<PortalIncident[]>([]);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [signoffNote, setSignoffNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);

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
    const qs = cid ? `?client_id=${encodeURIComponent(cid)}` : "";
    try {
      const [incRes, sumRes] = await Promise.all([
        apiRequest<PortalIncident[]>(`/portal/incidents${qs}`),
        apiRequest<MonthlySummary>(`/portal/monthly-summary${qs}`),
      ]);
      setIncidents(incRes);
      setSummary(sumRes);
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to load portal data",
      });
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
    setBanner(null);
    try {
      await apiRequest("/portal/monthly-summary/sign-off", {
        method: "POST",
        body: JSON.stringify({
          client_id: summary.client_id,
          period_month: summary.period_month,
          note: signoffNote.trim() || "Monthly security posture reviewed and acknowledged.",
        }),
      });
      setSignoffNote("");
      setBanner({ kind: "success", text: "Monthly executive sign-off recorded." });
      await loadPortal(summary.client_id);
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Sign-off failed",
      });
    } finally {
      setBusy(false);
    }
  };

  const canSignOff = user?.role === "client_md" || user?.role === "msp_admin";

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {summary ? `${summary.client_name} Portal` : "Client Executive Portal"}
          </h1>
          <p className="page-subtitle">
            Plain-language incident visibility, containment assurance, and monthly NIS2 sign-off.
          </p>
        </div>

        {isMsp && clients.length > 0 ? (
          <div className="page-actions">
            <select
              className="select"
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
          </div>
        ) : null}
      </div>

      {banner ? <div className={`banner ${banner.kind}`}>{banner.text}</div> : null}

      {summary ? (
        <KpiStrip>
          <KpiCell
            label="Monthly Incidents"
            value={summary.total_incidents}
            sub={`Period ${summary.period_month}`}
          />
          <KpiCell
            label="Critical or High"
            value={summary.critical_or_high}
            deltaTone={summary.critical_or_high > 0 ? "negative" : "positive"}
            sub="High-severity events"
          />
          <KpiCell
            label="Contained / Resolved"
            value={summary.contained_or_resolved}
            deltaTone="positive"
            sub={`${summary.actions_executed_simulated} containment actions`}
          />
          <KpiCell
            label="NIS2 Reportable"
            value={summary.reportable_incidents}
            sub="Tracked regulatory notices"
          />
        </KpiStrip>
      ) : null}

      {summary ? (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Monthly Management Sign-Off ({summary.period_month})</h2>
              <p className="card-subtitle">
                NIS2 accountability attestation for {summary.client_name}.
              </p>
            </div>
            <StatusDot
              tone={summary.signoff ? "emerald" : "amber"}
              label={summary.signoff ? "Signed Off" : "Awaiting Sign-Off"}
            />
          </div>

          {summary.signoff ? (
            <div className="banner success">
              <div>
                Signed off by <strong>{summary.signoff.signed_off_email}</strong> on{" "}
                {summary.signoff.signed_off_at
                  ? new Date(summary.signoff.signed_off_at).toLocaleString()
                  : "n/a"}
                {summary.signoff.note ? ` · "${summary.signoff.note}"` : ""}
              </div>
            </div>
          ) : canSignOff ? (
            <form onSubmit={handleSignoff} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 240 }}
                placeholder="Optional sign-off note..."
                value={signoffNote}
                onChange={(e) => setSignoffNote(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Recording..." : "Sign Off Monthly Summary"}
              </button>
            </form>
          ) : (
            <p className="muted" style={{ margin: 0 }}>
              Only the Managing Director (`client_md`) or MSP Admin can record the monthly sign-off.
            </p>
          )}
        </div>
      ) : null}

      <SectionRule label="Client-Visible Incidents" />

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Incident</th>
              <th>Plain-Language Summary</th>
              <th>Severity</th>
              <th>Status</th>
              <th>Actions</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {incidents.map((inc) => (
              <tr key={inc.case_id}>
                <td>
                  <div style={{ fontWeight: 600 }}>{inc.title}</div>
                  <div className="mono subtle" style={{ fontSize: 11 }}>
                    {inc.case_number}
                  </div>
                </td>
                <td style={{ maxWidth: 420 }}>{inc.plain_summary}</td>
                <td>
                  <span className={`badge ${inc.severity}`}>{inc.severity}</span>
                </td>
                <td>
                  <StatusDot
                    tone={
                      inc.status === "contained" || inc.status === "closed"
                        ? "emerald"
                        : "amber"
                    }
                    label={inc.status}
                  />
                </td>
                <td className="mono" style={{ fontSize: 12 }}>
                  {inc.actions_executed} exec / {inc.actions_pending} pend
                </td>
                <td className="mono subtle" style={{ fontSize: 12 }}>
                  {new Date(inc.last_event_at).toLocaleString()}
                </td>
              </tr>
            ))}
            {incidents.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted" style={{ textAlign: "center", padding: 24 }}>
                  No incidents recorded for this tenant.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}
