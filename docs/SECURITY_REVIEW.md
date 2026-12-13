# NightShift V1 Security Review

## Architecture & Control Summary

1. **Multi-Tenant Isolation (PostgreSQL RLS)**
   - Application queries run under the dedicated non-superuser role `nightshift_app` (`NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOBYPASSRLS`).
   - Every client-scoped table (`clients`, `users`, `user_recovery_codes`, `refresh_sessions`, `client_action_policies`, `audit_logs`, `security_events`, `simulator_scenarios`, `simulator_runs`, `cases`, `case_events`, `case_comments`, `case_feedback`, `jobs`, `investigations`, `action_requests`, `incident_reports`, `monthly_signoffs`) has `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`.
   - Every API and worker transaction binds `app.current_role`, `app.current_user_id`, `app.current_client_id`, and `app.msp_scope` via `set_config(..., true)`.
   - `simulator_scenarios` and `simulator_runs` (ground truth) are restricted to `msp_scope = 'all'` and MSP roles only.

2. **AI Safety & Prompt-Injection Resistance**
   - AI tools run inside `SET TRANSACTION READ ONLY` + `msp_scope = 'single'` bound to `case.client_id`.
   - The AI has zero write/containment tools.
   - `validate_investigation_output()` validates all AI output against strict Pydantic schemas and verifies every cited `event_id` against the client's retrieved events; any mismatch rejects the output and sets `case.status = 'needs_human'`.
   - Provider outages mark `case.ai_status = 'failed'` and `case.status = 'needs_human'` without blocking alert ingestion.

3. **Authentication, RBAC & Auditability**
   - Passwords hashed with Argon2id (`argon2-cffi`).
   - TOTP MFA (`pyotp`) secrets encrypted at rest with Fernet; 8 single-use recovery codes stored as HMAC-SHA256 hashes.
   - Short-lived JWT access tokens + DB-backed rotating refresh sessions with reuse detection (revoking all active sessions on reuse).
   - Sliding-window rate limiting on auth and API routes.
   - `audit_logs` is append-only (`UPDATE`/`DELETE` revoked from `nightshift_app` and blocked by DB trigger `trg_audit_logs_immutable`).

4. **Known V1 Limits**
   - Response actions (`end_sessions`, `block_signin`, `disable_mail_rule`, `isolate_device`) are 100% simulated in V1.
   - Rate limiting is in-memory per API worker process (replace with Redis for multi-replica horizontal scaling).
   - NIS2/GDPR drafts are labelled as drafts and never auto-submitted.
