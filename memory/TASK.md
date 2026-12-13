# Current Task

- **Current Phase:** V1 + Phase 8 Complete (Phases 1–8) — Verified & Pushed to GitHub.
- **Completed:**
  - Phase 1: PostgreSQL 16 RLS (`nightshift_app` `NOBYPASSRLS`), Argon2id + TOTP MFA, RBAC, append-only audit logs.
  - Phase 2–3: OCSF v1.3.0 ingestion, 3-client 8-scenario simulator, correlation engine, Case Desk API, `SKIP LOCKED` job worker.
  - Phase 4–5: Provider-neutral `LLMProvider` + zero-cost `MockLLMProvider`, read-only AI tools (`SET TRANSACTION READ ONLY`), strict evidence-ID validation, prompt-injection resistance, deterministic `PolicyEngine`, simulated actions & approvals API.
  - Phase 6–7: German/English NIS2 & GDPR draft reports with statutory countdowns, Client Portal + MD monthly sign-off, Accuracy & MSP Overview metrics, 10-screen React + TypeScript UI (Dark & Light mode) in `web` container, `docs/SECURITY_REVIEW.md`, `docs/DEPLOYMENT.md`, `DESIGN.md`.
  - Phase 8: Read-only Microsoft 365 / Entra ID / Defender connector (`client_connectors` with RLS + Fernet secret encryption, `GET /security/alerts_v2`, `GET /auditLogs/signIns`, `GET /auditLogs/directoryAudits`, `dry_run` + `live` modes, `/connectors` UI, `docs/M365_CONNECTOR.md`, `test_m365_connector.py`).
  - Verification: 27/27 pytest tests passing, `ruff check app tests` clean, fresh `docker compose down -v && docker compose up -d --build` verified (`8/8` accuracy, `10` pending approvals), browser QA verified across desktop & mobile.
- **Next:**
  - Phase 8 (real read-only Microsoft 365 / Entra ID / Defender connector) only when explicitly requested by user.
