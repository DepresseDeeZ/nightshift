from datetime import UTC, datetime
from typing import Any

import httpx

GRAPH_BASE_URL = "https://graph.microsoft.com/v1.0"
TOKEN_URL_TEMPLATE = "https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token"


class GraphConnectorError(RuntimeError):
    """Raised when Microsoft Entra ID / Graph v1.0 read-only calls fail."""


class MicrosoftGraphClient:
    """Strictly read-only Microsoft Graph v1.0 client (Client Credentials flow)."""

    def __init__(
        self,
        *,
        tenant_id: str,
        azure_client_id: str,
        client_secret: str,
        http_client: httpx.Client | None = None,
    ) -> None:
        self.tenant_id = tenant_id
        self.azure_client_id = azure_client_id
        self.client_secret = client_secret
        self._external_client = http_client

    def _client(self) -> httpx.Client:
        if self._external_client is not None:
            return self._external_client
        return httpx.Client(timeout=20.0)

    def acquire_token(self) -> str:
        token_url = TOKEN_URL_TEMPLATE.format(tenant_id=self.tenant_id)
        data = {
            "client_id": self.azure_client_id,
            "client_secret": self.client_secret,
            "scope": "https://graph.microsoft.com/.default",
            "grant_type": "client_credentials",
        }
        client = self._client()
        should_close = self._external_client is None
        try:
            resp = client.post(token_url, data=data)
            if resp.status_code >= 400:
                raise GraphConnectorError(
                    f"Entra token request failed ({resp.status_code}): {resp.text[:300]}"
                )
            token = resp.json().get("access_token")
            if not token:
                raise GraphConnectorError("Entra token response missing access_token")
            return str(token)
        except httpx.HTTPError as exc:
            raise GraphConnectorError(
                f"Network error contacting Entra token endpoint: {exc}"
            ) from exc
        finally:
            if should_close:
                client.close()

    def _get_json(
        self, token: str, path: str, params: dict[str, str] | None = None
    ) -> dict[str, Any]:
        url = f"{GRAPH_BASE_URL}{path}"
        headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}
        client = self._client()
        should_close = self._external_client is None
        try:
            resp = client.get(url, headers=headers, params=params)
            if resp.status_code >= 400:
                raise GraphConnectorError(
                    f"Graph GET {path} failed ({resp.status_code}): {resp.text[:300]}"
                )
            return dict(resp.json())
        except httpx.HTTPError as exc:
            raise GraphConnectorError(f"Network error calling Graph GET {path}: {exc}") from exc
        finally:
            if should_close:
                client.close()

    def test_connection(self) -> dict[str, str]:
        token = self.acquire_token()
        endpoints: dict[str, str] = {}
        for key, path in (
            ("security_alerts_v2", "/security/alerts_v2"),
            ("audit_sign_ins", "/auditLogs/signIns"),
        ):
            try:
                self._get_json(token, path, params={"$top": "1"})
                endpoints[key] = "ok"
            except GraphConnectorError as exc:
                endpoints[key] = f"error: {exc}"
        return endpoints

    def fetch_security_bundle(
        self,
        *,
        since: datetime | None = None,
        top: int = 50,
    ) -> dict[str, list[dict[str, Any]]]:
        token = self.acquire_token()
        since_iso = (
            since.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
            if since is not None
            else None
        )

        alerts_params: dict[str, str] = {"$top": str(top)}
        signin_params: dict[str, str] = {"$top": str(top)}
        audit_params: dict[str, str] = {"$top": str(top)}

        if since_iso:
            alerts_params["$filter"] = f"createdDateTime ge {since_iso}"
            signin_params["$filter"] = f"createdDateTime ge {since_iso}"
            audit_params["$filter"] = f"activityDateTime ge {since_iso}"

        alerts = self._get_json(token, "/security/alerts_v2", params=alerts_params)
        sign_ins = self._get_json(token, "/auditLogs/signIns", params=signin_params)
        dir_audits = self._get_json(token, "/auditLogs/directoryAudits", params=audit_params)

        return {
            "alerts_v2": list(alerts.get("value") or []),
            "sign_ins": list(sign_ins.get("value") or []),
            "directory_audits": list(dir_audits.get("value") or []),
        }
