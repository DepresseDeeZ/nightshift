from datetime import UTC, datetime
from uuid import UUID

import httpx
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import decrypt_secret, encrypt_secret
from app.db.models import Client, ClientConnector
from app.modules.ai_agent.service import investigate_case
from app.modules.audit.service import write_audit_log
from app.modules.connectors.graph_client import GraphConnectorError, MicrosoftGraphClient
from app.modules.connectors.graph_mapper import (
    build_dry_run_graph_bundle,
    map_graph_alert_v2,
    map_graph_directory_audit,
    map_graph_signin,
)
from app.modules.connectors.schemas import (
    ConnectorCreate,
    ConnectorOut,
    ConnectorSyncResult,
    ConnectorTestResult,
    ConnectorUpdate,
)
from app.modules.ingestion.ocsf import RawEventIn
from app.modules.ingestion.service import ingest_events


def to_connector_out(row: ClientConnector) -> ConnectorOut:
    return ConnectorOut(
        id=row.id,
        client_id=row.client_id,
        provider=row.provider,
        display_name=row.display_name,
        mode=row.mode,
        tenant_id=row.tenant_id,
        azure_client_id=row.azure_client_id,
        has_client_secret=bool(row.client_secret_encrypted),
        scopes=list(row.scopes or []),
        enabled=row.enabled,
        last_synced_at=row.last_synced_at,
        last_sync_status=row.last_sync_status,
        last_sync_error=row.last_sync_error,
        last_event_cursor=row.last_event_cursor,
        total_events_ingested=row.total_events_ingested,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def list_connectors(db: Session) -> list[ConnectorOut]:
    rows = list(
        db.scalars(select(ClientConnector).order_by(ClientConnector.created_at.desc())).all()
    )
    return [to_connector_out(r) for r in rows]


def create_connector(
    db: Session,
    *,
    payload: ConnectorCreate,
    actor_user_id: UUID,
    actor_email: str,
    actor_role: str,
    ip_address: str | None,
) -> ConnectorOut:
    if db.get(Client, payload.client_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")

    encrypted = (
        encrypt_secret(payload.client_secret.strip())
        if payload.client_secret and payload.client_secret.strip()
        else None
    )
    row = ClientConnector(
        client_id=payload.client_id,
        provider=payload.provider,
        display_name=payload.display_name.strip(),
        mode=payload.mode,
        tenant_id=payload.tenant_id.strip(),
        azure_client_id=payload.azure_client_id.strip(),
        client_secret_encrypted=encrypted,
        enabled=payload.enabled,
        created_by=actor_user_id,
        updated_by=actor_user_id,
    )
    db.add(row)
    try:
        db.flush()
    except IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A Microsoft Graph connector already exists for this client",
        ) from exc

    write_audit_log(
        db,
        actor_user_id=actor_user_id,
        actor_email=actor_email,
        actor_role=actor_role,
        client_id=row.client_id,
        action="connector.created",
        target_type="client_connector",
        target_id=str(row.id),
        ip_address=ip_address,
        details={"provider": row.provider, "mode": row.mode, "tenant_id": row.tenant_id},
    )
    return to_connector_out(row)


def update_connector(
    db: Session,
    *,
    connector_id: UUID,
    payload: ConnectorUpdate,
    actor_user_id: UUID,
    actor_email: str,
    actor_role: str,
    ip_address: str | None,
) -> ConnectorOut:
    row = db.get(ClientConnector, connector_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Connector not found")

    if payload.display_name is not None:
        row.display_name = payload.display_name.strip()
    if payload.mode is not None:
        if payload.mode == "live" and not (row.client_secret_encrypted or payload.client_secret):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="client_secret is required before switching to live mode",
            )
        row.mode = payload.mode
    if payload.tenant_id is not None:
        row.tenant_id = payload.tenant_id.strip()
    if payload.azure_client_id is not None:
        row.azure_client_id = payload.azure_client_id.strip()
    if payload.client_secret is not None and payload.client_secret.strip():
        row.client_secret_encrypted = encrypt_secret(payload.client_secret.strip())
    if payload.enabled is not None:
        row.enabled = payload.enabled
    row.updated_by = actor_user_id

    write_audit_log(
        db,
        actor_user_id=actor_user_id,
        actor_email=actor_email,
        actor_role=actor_role,
        client_id=row.client_id,
        action="connector.updated",
        target_type="client_connector",
        target_id=str(row.id),
        ip_address=ip_address,
        details={"mode": row.mode, "enabled": row.enabled},
    )
    return to_connector_out(row)


def delete_connector(
    db: Session,
    *,
    connector_id: UUID,
    actor_user_id: UUID,
    actor_email: str,
    actor_role: str,
    ip_address: str | None,
) -> None:
    row = db.get(ClientConnector, connector_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Connector not found")

    client_id = row.client_id
    db.delete(row)
    write_audit_log(
        db,
        actor_user_id=actor_user_id,
        actor_email=actor_email,
        actor_role=actor_role,
        client_id=client_id,
        action="connector.deleted",
        target_type="client_connector",
        target_id=str(connector_id),
        ip_address=ip_address,
        details={},
    )


def test_connector(
    db: Session,
    *,
    connector_id: UUID,
    actor_user_id: UUID,
    actor_email: str,
    actor_role: str,
    ip_address: str | None,
    http_client: httpx.Client | None = None,
) -> ConnectorTestResult:
    row = db.get(ClientConnector, connector_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Connector not found")

    if row.mode == "dry_run":
        result = ConnectorTestResult(
            ok=True,
            mode="dry_run",
            message="Dry-run Graph v1.0 fixture endpoints ready (zero external calls).",
            endpoints={"security_alerts_v2": "ok (dry_run)", "audit_sign_ins": "ok (dry_run)"},
        )
    else:
        if not row.client_secret_encrypted:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Live connector is missing an encrypted client_secret",
            )
        secret = decrypt_secret(row.client_secret_encrypted)
        client = MicrosoftGraphClient(
            tenant_id=row.tenant_id,
            azure_client_id=row.azure_client_id,
            client_secret=secret,
            http_client=http_client,
        )
        try:
            endpoints = client.test_connection()
            ok = all(v == "ok" for v in endpoints.values())
            msg = (
                "Connected to Microsoft Graph v1.0."
                if ok
                else "One or more Graph endpoints failed."
            )
            result = ConnectorTestResult(
                ok=ok,
                mode="live",
                message=msg,
                endpoints=endpoints,
            )
        except GraphConnectorError as exc:
            result = ConnectorTestResult(
                ok=False,
                mode="live",
                message=str(exc),
                endpoints={"security_alerts_v2": "error", "audit_sign_ins": "error"},
            )

    write_audit_log(
        db,
        actor_user_id=actor_user_id,
        actor_email=actor_email,
        actor_role=actor_role,
        client_id=row.client_id,
        action="connector.tested",
        target_type="client_connector",
        target_id=str(row.id),
        ip_address=ip_address,
        outcome="success" if result.ok else "failure",
        details={"mode": result.mode, "endpoints": result.endpoints},
    )
    return result


def sync_connector(
    db: Session,
    *,
    connector_id: UUID,
    auto_investigate: bool,
    actor_user_id: UUID,
    actor_email: str,
    actor_role: str,
    ip_address: str | None,
    http_client: httpx.Client | None = None,
    session_factory=None,
) -> ConnectorSyncResult:
    row = db.get(ClientConnector, connector_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Connector not found")
    if not row.enabled:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Connector is disabled; enable it before syncing",
        )

    client_obj = db.get(Client, row.client_id)
    client_slug = client_obj.slug if client_obj else "tenant"
    now = datetime.now(UTC)

    try:
        if row.mode == "dry_run":
            bundle = build_dry_run_graph_bundle(client_slug)
        else:
            if not row.client_secret_encrypted:
                raise GraphConnectorError("Missing encrypted client_secret for live mode")
            secret = decrypt_secret(row.client_secret_encrypted)
            graph = MicrosoftGraphClient(
                tenant_id=row.tenant_id,
                azure_client_id=row.azure_client_id,
                client_secret=secret,
                http_client=http_client,
            )
            bundle = graph.fetch_security_bundle(since=row.last_event_cursor)
    except GraphConnectorError as exc:
        row.last_synced_at = now
        row.last_sync_status = "error"
        row.last_sync_error = str(exc)[:1000]
        write_audit_log(
            db,
            actor_user_id=actor_user_id,
            actor_email=actor_email,
            actor_role=actor_role,
            client_id=row.client_id,
            action="connector.synced",
            target_type="client_connector",
            target_id=str(row.id),
            ip_address=ip_address,
            outcome="failure",
            details={"mode": row.mode, "error": str(exc)[:300]},
        )
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    raw_events: list[RawEventIn] = []
    for alert in bundle.get("alerts_v2") or []:
        raw_events.append(map_graph_alert_v2(row.client_id, alert))
    for signin in bundle.get("sign_ins") or []:
        raw_events.append(map_graph_signin(row.client_id, signin))
    for audit in bundle.get("directory_audits") or []:
        raw_events.append(map_graph_directory_audit(row.client_id, audit))

    ingest_res = ingest_events(
        db,
        raw_events=raw_events,
        actor_user_id=actor_user_id,
        actor_email=actor_email,
        actor_role=actor_role,
        ip_address=ip_address,
    )

    investigated_case_ids: list[UUID] = []
    if auto_investigate and ingest_res.case_ids:
        for cid in dict.fromkeys(ingest_res.case_ids):
            investigate_case(
                db,
                case_id=cid,
                actor_user_id=actor_user_id,
                actor_email=actor_email,
                actor_role=actor_role,
                ip_address=ip_address,
                session_factory=session_factory,
            )
            investigated_case_ids.append(cid)

    row.last_synced_at = now
    row.last_sync_status = "ok"
    row.last_sync_error = None
    row.last_event_cursor = now
    row.total_events_ingested += ingest_res.ingested_count

    write_audit_log(
        db,
        actor_user_id=actor_user_id,
        actor_email=actor_email,
        actor_role=actor_role,
        client_id=row.client_id,
        action="connector.synced",
        target_type="client_connector",
        target_id=str(row.id),
        ip_address=ip_address,
        details={
            "mode": row.mode,
            "fetched_count": len(raw_events),
            "ingested_count": ingest_res.ingested_count,
            "duplicate_count": ingest_res.duplicate_count,
            "case_ids": [str(c) for c in ingest_res.case_ids],
        },
    )

    return ConnectorSyncResult(
        connector_id=row.id,
        mode=row.mode,
        fetched_count=len(raw_events),
        ingested_count=ingest_res.ingested_count,
        duplicate_count=ingest_res.duplicate_count,
        case_ids=ingest_res.case_ids,
        investigated_case_ids=investigated_case_ids,
        synced_at=now,
    )
