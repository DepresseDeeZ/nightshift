from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from app.modules.ingestion.ocsf import EventType, RawEventIn

_GRAPH_SEVERITY_TO_OCSF: dict[str, int] = {
    "informational": 1,
    "low": 2,
    "medium": 3,
    "high": 4,
    "critical": 5,
}

_SIGNIN_RISK_TO_OCSF: dict[str, int] = {
    "none": 1,
    "hidden": 1,
    "low": 2,
    "medium": 3,
    "high": 4,
}


def _parse_graph_dt(raw_val: str | None) -> datetime:
    if not raw_val:
        return datetime.now(UTC)
    normalized = raw_val.replace("Z", "+00:00")
    dt = datetime.fromisoformat(normalized)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt


def map_graph_alert_v2(client_id: UUID, alert: dict[str, Any]) -> RawEventIn:
    alert_id = str(alert.get("id") or "unknown")
    title = str(alert.get("title") or "Microsoft Defender alert")
    description = str(alert.get("description") or "").strip()
    message = f"{title}: {description}" if description else title
    severity_str = str(alert.get("severity") or "medium").lower()
    severity_id = _GRAPH_SEVERITY_TO_OCSF.get(severity_str, 3)

    actor_email: str | None = None
    device_id: str | None = None
    src_ip: str | None = None
    for ev in alert.get("evidence") or []:
        if not isinstance(ev, dict):
            continue
        odata_type = str(ev.get("@odata.type") or "")
        if "userEvidence" in odata_type and not actor_email:
            acct = ev.get("userAccount") or {}
            upn = acct.get("userPrincipalName") or acct.get("accountName")
            if upn:
                actor_email = str(upn).lower()
        elif "deviceEvidence" in odata_type and not device_id:
            dev = ev.get("deviceDnsName") or ev.get("mdeDeviceId")
            if dev:
                device_id = str(dev)
        elif "ipEvidence" in odata_type and not src_ip:
            ip = ev.get("ipAddress")
            if ip:
                src_ip = str(ip)

    service_src = str(alert.get("serviceSource") or "").lower()
    event_type: EventType = (
        "sign_in"
        if "identity" in service_src or "entra" in service_src
        else "endpoint_alert"
    )

    return RawEventIn(
        client_id=client_id,
        external_event_id=f"m365-alert-{alert_id}",
        source_provider="microsoft_defender",
        event_type=event_type,
        severity_id=severity_id,
        event_time=_parse_graph_dt(alert.get("createdDateTime")),
        message=message[:4000],
        actor_email=actor_email,
        device_id=device_id,
        src_ip=src_ip,
        resource={
            "graph_alert_id": alert_id,
            "category": alert.get("category"),
            "service_source": alert.get("serviceSource"),
            "mitre_techniques": alert.get("mitreTechniques") or [],
        },
        raw_data=alert,
    )


def map_graph_signin(client_id: UUID, signin: dict[str, Any]) -> RawEventIn:
    signin_id = str(signin.get("id") or "unknown")
    upn = signin.get("userPrincipalName")
    actor_email = str(upn).lower() if upn else None
    src_ip = str(signin.get("ipAddress")) if signin.get("ipAddress") else None
    dev_detail = signin.get("deviceDetail") or {}
    device_id = (
        str(dev_detail.get("displayName") or dev_detail.get("deviceId"))
        if (dev_detail.get("displayName") or dev_detail.get("deviceId"))
        else None
    )

    risk_level = str(signin.get("riskLevelAggregated") or "none").lower()
    severity_id = _SIGNIN_RISK_TO_OCSF.get(risk_level, 1)
    status_obj = signin.get("status") or {}
    error_code = status_obj.get("errorCode", 0)
    if severity_id == 1 and error_code not in (0, None):
        severity_id = 2

    loc = signin.get("location") or {}
    city = loc.get("city") or "Unknown"
    country = loc.get("countryOrRegion") or "??"
    app_name = signin.get("appDisplayName") or "Microsoft 365"
    failure_reason = status_obj.get("failureReason") or "Sign-in succeeded"
    message = (
        f"Entra ID sign-in for {actor_email or 'unknown'} to {app_name} "
        f"from {src_ip or 'unknown'} ({city}, {country}) [risk={risk_level}]: {failure_reason}"
    )

    return RawEventIn(
        client_id=client_id,
        external_event_id=f"m365-signin-{signin_id}",
        source_provider="microsoft_entra_id",
        event_type="sign_in",
        severity_id=severity_id,
        event_time=_parse_graph_dt(signin.get("createdDateTime")),
        message=message[:4000],
        actor_email=actor_email,
        device_id=device_id,
        src_ip=src_ip,
        resource={
            "app_display_name": app_name,
            "risk_level": risk_level,
            "error_code": error_code,
            "location": loc,
        },
        raw_data=signin,
    )


def map_graph_directory_audit(client_id: UUID, audit: dict[str, Any]) -> RawEventIn:
    audit_id = str(audit.get("id") or "unknown")
    activity = str(audit.get("activityDisplayName") or "Directory audit event")
    category = str(audit.get("category") or "DirectoryManagement")

    initiated_by = audit.get("initiatedBy") or {}
    user_info = initiated_by.get("user") or {}
    actor_email = (
        str(user_info["userPrincipalName"]).lower()
        if user_info.get("userPrincipalName")
        else None
    )
    src_ip = str(user_info["ipAddress"]) if user_info.get("ipAddress") else None

    activity_lower = activity.lower()
    if "mfa" in activity_lower or "authentication method" in activity_lower:
        event_type: EventType = "mfa_prompt"
        severity_id = 3
    elif "inbox" in activity_lower or "mail" in activity_lower or "forwarding" in activity_lower:
        event_type = "mailbox_rule"
        severity_id = 4
    else:
        event_type = "file_access"
        severity_id = 2

    message = f"Entra Directory Audit [{category}]: {activity} by {actor_email or 'system'}"

    return RawEventIn(
        client_id=client_id,
        external_event_id=f"m365-diraudit-{audit_id}",
        source_provider="microsoft_entra_id",
        event_type=event_type,
        severity_id=severity_id,
        event_time=_parse_graph_dt(audit.get("activityDateTime")),
        message=message[:4000],
        actor_email=actor_email,
        device_id=None,
        src_ip=src_ip,
        resource={
            "category": category,
            "activity": activity,
            "result": audit.get("result"),
        },
        raw_data=audit,
    )


def build_dry_run_graph_bundle(client_slug: str) -> dict[str, list[dict[str, Any]]]:
    now = datetime.now(UTC)
    actor = f"finance.lead@{client_slug}.example"
    ts_signin = (now - timedelta(minutes=12)).isoformat().replace("+00:00", "Z")
    ts_audit = (now - timedelta(minutes=9)).isoformat().replace("+00:00", "Z")
    ts_alert = (now - timedelta(minutes=6)).isoformat().replace("+00:00", "Z")

    return {
        "sign_ins": [
            {
                "id": f"dryrun-signin-{client_slug}-001",
                "createdDateTime": ts_signin,
                "userPrincipalName": actor,
                "appDisplayName": "Microsoft 365 Exchange Online",
                "ipAddress": "185.220.101.45",
                "riskLevelAggregated": "high",
                "location": {"city": "Bucharest", "countryOrRegion": "RO"},
                "deviceDetail": {"deviceId": "m365-dev-unknown-01", "displayName": "UNKNOWN-EDGE"},
                "status": {"errorCode": 0, "failureReason": "Success"},
            }
        ],
        "directory_audits": [
            {
                "id": f"dryrun-audit-{client_slug}-001",
                "activityDateTime": ts_audit,
                "category": "UserManagement",
                "activityDisplayName": "User registered security info (MFA method added)",
                "result": "success",
                "initiatedBy": {
                    "user": {"userPrincipalName": actor, "ipAddress": "185.220.101.45"}
                },
            }
        ],
        "alerts_v2": [
            {
                "id": f"dryrun-alert-{client_slug}-001",
                "createdDateTime": ts_alert,
                "title": "Suspicious inbox forwarding rule after anomalous Entra sign-in",
                "description": (
                    "Microsoft Defender for Office 365 detected external forwarding rule "
                    f"on {actor}."
                ),
                "severity": "high",
                "category": "InitialAccess",
                "serviceSource": "microsoftDefenderForOffice365",
                "mitreTechniques": ["T1078", "T1114.003"],
                "evidence": [
                    {
                        "@odata.type": "#microsoft.graph.security.userEvidence",
                        "userAccount": {"userPrincipalName": actor},
                    },
                    {
                        "@odata.type": "#microsoft.graph.security.ipEvidence",
                        "ipAddress": "185.220.101.45",
                    },
                ],
            }
        ],
    }
