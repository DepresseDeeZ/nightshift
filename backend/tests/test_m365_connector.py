import json
from uuid import UUID

import httpx
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.core.rls import RLSContext, apply_rls_context
from app.modules.connectors.graph_mapper import (
    map_graph_alert_v2,
    map_graph_directory_audit,
    map_graph_signin,
)
from app.modules.connectors.service import sync_connector
from app.modules.connectors.service import test_connector as run_connector_test
from tests.conftest import login_and_get_tokens


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_graph_v1_ocsf_mapping() -> None:
    cid = UUID("11111111-1111-1111-1111-111111111111")

    alert_ev = map_graph_alert_v2(
        cid,
        {
            "id": "al-1",
            "createdDateTime": "2026-12-13T02:00:00Z",
            "title": "Suspicious inbox rule",
            "description": "External forwarding detected",
            "severity": "high",
            "serviceSource": "microsoftDefenderForOffice365",
            "evidence": [
                {
                    "@odata.type": "#microsoft.graph.security.userEvidence",
                    "userAccount": {"userPrincipalName": "Alice@Alpha.Example"},
                },
                {
                    "@odata.type": "#microsoft.graph.security.ipEvidence",
                    "ipAddress": "185.220.101.45",
                },
            ],
        },
    )
    assert alert_ev.external_event_id == "m365-alert-al-1"
    assert alert_ev.source_provider == "microsoft_defender"
    assert alert_ev.severity_id == 4
    assert alert_ev.actor_email == "alice@alpha.example"
    assert alert_ev.src_ip == "185.220.101.45"

    signin_ev = map_graph_signin(
        cid,
        {
            "id": "si-1",
            "createdDateTime": "2026-12-13T01:55:00Z",
            "userPrincipalName": "alice@alpha.example",
            "ipAddress": "185.220.101.45",
            "riskLevelAggregated": "high",
            "appDisplayName": "Microsoft 365",
            "location": {"city": "Bucharest", "countryOrRegion": "RO"},
            "status": {"errorCode": 0, "failureReason": "Success"},
        },
    )
    assert signin_ev.external_event_id == "m365-signin-si-1"
    assert signin_ev.event_type == "sign_in"
    assert signin_ev.severity_id == 4

    audit_ev = map_graph_directory_audit(
        cid,
        {
            "id": "da-1",
            "activityDateTime": "2026-12-13T01:58:00Z",
            "category": "UserManagement",
            "activityDisplayName": "User registered security info (MFA method added)",
            "result": "success",
            "initiatedBy": {
                "user": {"userPrincipalName": "alice@alpha.example", "ipAddress": "185.220.101.45"}
            },
        },
    )
    assert audit_ev.external_event_id == "m365-diraudit-da-1"
    assert audit_ev.event_type == "mfa_prompt"
    assert audit_ev.severity_id == 3


def test_dry_run_connector_lifecycle_dedup_and_rbac(
    client: TestClient,
    seed_two_clients_and_users: dict,
    owner_engine: Engine,
) -> None:
    pw = seed_two_clients_and_users["password"]
    client_a_id = str(seed_two_clients_and_users["client_a_id"])

    admin_token = login_and_get_tokens(client, "admin@nightshift.example", pw)["access_token"]
    tech_token = login_and_get_tokens(client, "tech@nightshift.example", pw)["access_token"]
    lead_token = login_and_get_tokens(client, "lead@alpha.example", pw)["access_token"]

    # Client user cannot access /connectors
    r_forbid = client.get("/api/v1/connectors", headers=_auth_header(lead_token))
    assert r_forbid.status_code == 403

    # Technician cannot create a connector
    r_tech_create = client.post(
        "/api/v1/connectors",
        headers=_auth_header(tech_token),
        json={
            "client_id": client_a_id,
            "display_name": "Alpha M365",
            "mode": "dry_run",
            "tenant_id": "11111111-1111-1111-1111-111111111111",
            "azure_client_id": "22222222-2222-2222-2222-222222222222",
        },
    )
    assert r_tech_create.status_code == 403

    # Admin creates a dry_run connector with an optional secret to verify encryption at rest
    r_create = client.post(
        "/api/v1/connectors",
        headers=_auth_header(admin_token),
        json={
            "client_id": client_a_id,
            "display_name": "Alpha M365 Dry Run",
            "mode": "dry_run",
            "tenant_id": "11111111-1111-1111-1111-111111111111",
            "azure_client_id": "22222222-2222-2222-2222-222222222222",
            "client_secret": "super-secret-value-never-leak",
        },
    )
    assert r_create.status_code == 201, r_create.text
    created = r_create.json()
    assert created["has_client_secret"] is True
    assert "super-secret-value-never-leak" not in json.dumps(created)
    connector_id = created["id"]

    # Verify secret is encrypted in PostgreSQL
    with owner_engine.connect() as conn:
        enc_val = conn.execute(
            text("SELECT client_secret_encrypted FROM client_connectors WHERE id = :cid"),
            {"cid": connector_id},
        ).scalar_one()
        assert enc_val is not None
        assert "super-secret-value-never-leak" not in enc_val

    # Tech can test connection
    r_test = client.post(
        f"/api/v1/connectors/{connector_id}/test",
        headers=_auth_header(tech_token),
    )
    assert r_test.status_code == 200, r_test.text
    assert r_test.json()["ok"] is True

    # Tech can sync (ingests 3 events, correlates case, runs AI investigation)
    r_sync1 = client.post(
        f"/api/v1/connectors/{connector_id}/sync",
        headers=_auth_header(tech_token),
        json={"auto_investigate": True},
    )
    assert r_sync1.status_code == 200, r_sync1.text
    sync1 = r_sync1.json()
    assert sync1["fetched_count"] == 3
    assert sync1["ingested_count"] == 3
    assert sync1["duplicate_count"] == 0
    assert len(sync1["case_ids"]) >= 1
    assert len(sync1["investigated_case_ids"]) >= 1

    # Second sync deduplicates all 3 events
    r_sync2 = client.post(
        f"/api/v1/connectors/{connector_id}/sync",
        headers=_auth_header(tech_token),
        json={"auto_investigate": False},
    )
    assert r_sync2.status_code == 200, r_sync2.text
    sync2 = r_sync2.json()
    assert sync2["ingested_count"] == 0
    assert sync2["duplicate_count"] == 3

    # Tech cannot delete connector; Admin can
    r_tech_del = client.delete(
        f"/api/v1/connectors/{connector_id}",
        headers=_auth_header(tech_token),
    )
    assert r_tech_del.status_code == 403

    r_admin_del = client.delete(
        f"/api/v1/connectors/{connector_id}",
        headers=_auth_header(admin_token),
    )
    assert r_admin_del.status_code == 204


def test_live_mode_read_only_graph_mock_transport(
    client: TestClient,
    seed_two_clients_and_users: dict,
    app_engine: Engine,
) -> None:
    pw = seed_two_clients_and_users["password"]
    client_a_id = str(seed_two_clients_and_users["client_a_id"])
    admin_id = seed_two_clients_and_users["msp_admin_id"]
    admin_token = login_and_get_tokens(client, "admin@nightshift.example", pw)["access_token"]

    r_create = client.post(
        "/api/v1/connectors",
        headers=_auth_header(admin_token),
        json={
            "client_id": client_a_id,
            "display_name": "Alpha Live M365",
            "mode": "live",
            "tenant_id": "aaaa1111-2222-3333-4444-555566667777",
            "azure_client_id": "bbbb1111-2222-3333-4444-555566667777",
            "client_secret": "live-app-secret-12345",
        },
    )
    assert r_create.status_code == 201, r_create.text
    connector_id = UUID(r_create.json()["id"])

    observed_requests: list[tuple[str, str]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        observed_requests.append((request.method, str(request.url)))
        url = str(request.url)
        if "oauth2/v2.0/token" in url:
            assert request.method == "POST"
            return httpx.Response(200, json={"access_token": "mock-graph-token"})
        # Every Graph API call must be strictly read-only GET
        assert request.method == "GET", f"Non-GET Graph call forbidden: {request.method} {url}"
        if "/security/alerts_v2" in url:
            return httpx.Response(
                200,
                json={
                    "value": [
                        {
                            "id": "live-alert-99",
                            "createdDateTime": "2026-12-13T03:10:00Z",
                            "title": "Password spray from anomalous IP",
                            "description": "Multiple failed sign-ins detected",
                            "severity": "high",
                            "serviceSource": "microsoftDefenderForIdentity",
                            "evidence": [
                                {
                                    "@odata.type": "#microsoft.graph.security.userEvidence",
                                    "userAccount": {"userPrincipalName": "cfo@alpha.example"},
                                }
                            ],
                        }
                    ]
                },
            )
        if "/auditLogs/signIns" in url:
            return httpx.Response(200, json={"value": []})
        if "/auditLogs/directoryAudits" in url:
            return httpx.Response(200, json={"value": []})
        return httpx.Response(404, json={"error": "unexpected"})

    mock_http = httpx.Client(transport=httpx.MockTransport(handler))

    with Session(app_engine) as db:
        apply_rls_context(db, RLSContext(role="msp_admin", msp_scope="all"))
        test_res = run_connector_test(
            db,
            connector_id=connector_id,
            actor_user_id=admin_id,
            actor_email="admin@nightshift.example",
            actor_role="msp_admin",
            ip_address="127.0.0.1",
            http_client=mock_http,
        )
        assert test_res.ok is True

        sync_res = sync_connector(
            db,
            connector_id=connector_id,
            auto_investigate=False,
            actor_user_id=admin_id,
            actor_email="admin@nightshift.example",
            actor_role="msp_admin",
            ip_address="127.0.0.1",
            http_client=mock_http,
        )
        db.commit()

    assert sync_res.fetched_count == 1
    assert sync_res.ingested_count == 1
    graph_methods = [m for m, u in observed_requests if "graph.microsoft.com" in u]
    assert graph_methods and all(m == "GET" for m in graph_methods)
