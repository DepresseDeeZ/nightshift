import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest, MspOverview } from "../api/client";
import { Layout } from "../components/Layout";
import {
  ClientAvatar,
  KpiCell,
  KpiStrip,
  SectionRule,
  SegmentedBreakdown,
  StatusDot,
  ThreatGlobeWidget,
} from "../components/SecurityWidgets";

type TenantTab = "all" | "attention" | "nis2";

export function MspOverviewPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<MspOverview | null>(null);
  const [tab, setTab] = useState<TenantTab>("all");
  const [simRunning, setSimRunning] = useState(false);
  const [simMessage, setSimMessage] = useState("");
  const [error, setError] = useState("");

  const loadOverview = async () => {
    try {
      const res = await apiRequest<MspOverview>("/metrics/overview");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load overview");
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
      const runs = await apiRequest<Array<{ run_id: string; case_id: string }>>(
        "/simulator/run",
        { method: "POST", body: "{}" }
      );
      setSimMessage(
        `Simulated ${runs.length} attack scenario${runs.length === 1 ? "" : "s"} and queued triage.`
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulator run failed");
    } finally {
      setSimRunning(false);
    }
  };

  const filteredClients = (data?.clients || []).filter((c) => {
    if (tab === "attention") return c.critical_cases > 0 || c.pending_approvals > 0;
    if (tab === "nis2") return c.nis2_regulated;
    return true;
  });

  const resolvedCount = Math.max(0, (data?.total_cases || 0) - (data?.open_cases || 0));

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">Operations Overview</h1>
          <p className="page-subtitle">
            {data
              ? `${data.total_clients} managed tenants · ${data.total_events} OCSF events · ${data.total_investigations} AI investigations`
              : "Loading live multi-tenant telemetry..."}
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn" onClick={() => navigate("/queue")}>
            Open Triage Queue
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={runSimulator}
            disabled={simRunning}
          >
            {simRunning ? "Simulating..." : "Run Attack Simulator"}
          </button>
        </div>
      </div>

      {error ? <div className="banner error">{error}</div> : null}
      {simMessage ? <div className="banner success">{simMessage}</div> : null}

      <div className="underline-tabs" role="tablist" aria-label="Overview views">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "all"}
          className={`underline-tab ${tab === "all" ? "active" : ""}`}
          onClick={() => setTab("all")}
        >
          All Tenants <span className="tab-count">{data?.clients.length ?? 0}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "attention"}
          className={`underline-tab ${tab === "attention" ? "active" : ""}`}
          onClick={() => setTab("attention")}
        >
          Needs Attention{" "}
          <span className="tab-count">
            {(data?.clients || []).filter((c) => c.critical_cases > 0 || c.pending_approvals > 0)
              .length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "nis2"}
          className={`underline-tab ${tab === "nis2" ? "active" : ""}`}
          onClick={() => setTab("nis2")}
        >
          NIS2 Regulated{" "}
          <span className="tab-count">
            {(data?.clients || []).filter((c) => c.nis2_regulated).length}
          </span>
        </button>
      </div>

      {data ? (
        <>
          <KpiStrip>
            <KpiCell
              label="Open Cases"
              value={data.open_cases}
              delta={`${data.total_cases} total`}
              deltaTone="neutral"
              sub={`${data.needs_human_cases} awaiting human review`}
              sparkSeed={[8, 12, 10, 15, 13, 18, 16, Math.max(4, data.open_cases)]}
            />
            <KpiCell
              label="Critical Severity"
              value={data.critical_cases}
              delta={data.critical_cases > 0 ? "Priority" : "Clear"}
              deltaTone={data.critical_cases > 0 ? "negative" : "positive"}
              sub="Active high-impact alerts"
              sparkSeed={[2, 4, 3, 5, 2, 3, 2, Math.max(1, data.critical_cases)]}
            />
            <KpiCell
              label="Pending Approvals"
              value={data.pending_approvals}
              delta={data.pending_approvals > 0 ? "Action req" : "Nominal"}
              deltaTone={data.pending_approvals > 0 ? "negative" : "positive"}
              sub="Bounded containment gates"
              sparkSeed={[5, 6, 4, 8, 7, 5, 4, Math.max(1, data.pending_approvals)]}
            />
            <KpiCell
              label="NIS2 Reportable"
              value={data.reportable_cases}
              delta="24h / 72h SLA"
              deltaTone="positive"
              sub="Regulated incident clock"
              sparkSeed={[1, 2, 2, 3, 2, 3, 4, Math.max(1, data.reportable_cases)]}
            />
          </KpiStrip>

          <section className="analytics-hero">
            <div className="hero-left">
              <div>
                <div className="hero-eyebrow">Autonomous Triage Posture</div>
                <div className="hero-headline-row" style={{ marginTop: 6 }}>
                  <span className="hero-big-num">{data.total_cases}</span>
                  <span className="hero-delta-pill">
                    {data.total_investigations} AI runs
                  </span>
                </div>
                <p className="card-subtitle" style={{ marginTop: 4 }}>
                  Correlated cases across {data.total_clients} managed DACH tenants
                </p>
              </div>

              <SegmentedBreakdown
                segments={[
                  {
                    label: "Critical",
                    count: data.critical_cases,
                    color: "var(--accent-red)",
                  },
                  {
                    label: "Needs Human",
                    count: data.needs_human_cases,
                    color: "var(--accent-amber)",
                  },
                  {
                    label: "Open",
                    count: Math.max(0, data.open_cases - data.critical_cases),
                    color: "var(--accent-violet)",
                  },
                  {
                    label: "Resolved",
                    count: resolvedCount,
                    color: "var(--accent-emerald)",
                  },
                ]}
              />
            </div>

            <ThreatGlobeWidget
              tags={[
                {
                  label: "DACH",
                  value: `${data.total_clients} tenants`,
                  tone: "emerald",
                  style: { top: 22, right: 10 },
                },
                {
                  label: "Events",
                  value: data.total_events,
                  tone: "violet",
                  style: { bottom: 32, left: 8 },
                },
              ]}
            />
          </section>

          <SectionRule label="Managed Tenants" />

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tenant</th>
                  <th>Region</th>
                  <th>Compliance</th>
                  <th>Open Cases</th>
                  <th>Critical</th>
                  <th>Approvals</th>
                  <th>Posture</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((c) => (
                  <tr
                    key={c.client_id}
                    className="clickable-row"
                    onClick={() => navigate(`/queue?client_id=${c.client_id}`)}
                  >
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <ClientAvatar name={c.name} />
                        <div>
                          <div style={{ fontWeight: 600 }}>{c.name}</div>
                          <div className="subtle mono" style={{ fontSize: 11 }}>
                            {c.slug}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="mono">{c.country}</td>
                    <td>
                      {c.nis2_regulated ? (
                        <span className="badge violet">NIS2</span>
                      ) : (
                        <span className="badge">Standard</span>
                      )}
                    </td>
                    <td className="mono">{c.open_cases}</td>
                    <td className="mono">
                      {c.critical_cases > 0 ? (
                        <span className="badge critical">{c.critical_cases}</span>
                      ) : (
                        "0"
                      )}
                    </td>
                    <td className="mono">{c.pending_approvals}</td>
                    <td>
                      <StatusDot
                        tone={
                          c.critical_cases > 0
                            ? "red"
                            : c.pending_approvals > 0
                            ? "amber"
                            : "emerald"
                        }
                        label={
                          c.critical_cases > 0
                            ? "Critical"
                            : c.pending_approvals > 0
                            ? "Review"
                            : "Nominal"
                        }
                      />
                    </td>
                  </tr>
                ))}
                {filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="muted" style={{ textAlign: "center", padding: 24 }}>
                      No tenants match this filter.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </Layout>
  );
}
