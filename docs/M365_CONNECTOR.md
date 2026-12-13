# Microsoft 365 / Entra ID / Defender Connector (Phase 8)

NightShift connects to Microsoft 365 using a **strictly read-only** Microsoft Graph v1.0 integration. It never requests write permissions and never performs `POST`, `PATCH`, or `DELETE` calls against Microsoft Graph.

## 1. Endpoints & Least-Privileged Permissions

| Purpose | Microsoft Graph v1.0 Endpoint | Required Application Permission |
| :--- | :--- | :--- |
| Token acquisition | `POST https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token` | Client Credentials (`https://graph.microsoft.com/.default`) |
| Defender / Security alerts | `GET https://graph.microsoft.com/v1.0/security/alerts_v2` | `SecurityAlert.Read.All` |
| Entra ID sign-in logs | `GET https://graph.microsoft.com/v1.0/auditLogs/signIns` | `AuditLog.Read.All` |
| Entra ID directory audits | `GET https://graph.microsoft.com/v1.0/auditLogs/directoryAudits` | `AuditLog.Read.All` |

## 2. Azure Entra App Registration (Live Mode)

1. In the customer's Microsoft Entra admin center, go to **App registrations -> New registration**.
2. Name the app (for example `NightShift-ReadOnly-SOC`) as a **Single tenant** app and click **Register**.
3. Copy the **Directory (tenant) ID** and **Application (client) ID**.
4. Under **Certificates & secrets -> New client secret**, create a secret and copy its **Value** (NightShift encrypts it at rest with Fernet using `MFA_ENCRYPTION_KEY`).
5. Under **API permissions -> Add a permission -> Microsoft Graph -> Application permissions**, add:
   - `SecurityAlert.Read.All`
   - `AuditLog.Read.All`
6. Click **Grant admin consent** for the customer's tenant.
7. In NightShift, open **M365 Connectors (`/connectors`)**, click **Add Connector**, select the client, choose **Live**, and paste the Tenant ID, App ID, and Client Secret.
8. Click **Test Connection**, then **Sync Now** to pull alerts, correlate cases, and trigger bounded AI triage.

## 3. Zero-Cost Testing (Dry Run Mode)

If you do not have a paid Azure tenant, select **Dry Run** when adding a connector in NightShift. Clicking **Test Connection** and **Sync Now** uses official Graph v1.0 JSON payload fixtures (`alerts_v2`, `signIns`, `directoryAudits`) to exercise the full OCSF normalization, correlation, AI investigation, and approval pipeline at `$0` cost.
