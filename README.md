# NightShift

Multi-tenant defensive AI Security Operations (SOC) platform built for Managed Service Providers (MSPs) serving mid-sized European businesses.

## Overview

- **Multi-tenant isolation:** Strict client separation enforced in PostgreSQL via Row-Level Security (RLS) using a dedicated non-superuser role (`nightshift_app`) and `FORCE ROW LEVEL SECURITY`.
- **OCSF-aligned ingestion:** Unified security event schema for sign-ins, mailbox rules, MFA prompts, file access, and endpoint alerts.
- **Evidence-linked AI investigation:** Read-only investigation agents that cite verifiable event IDs for every claim, with strict schema validation and prompt-injection resistance.
- **Rule-based response policy:** Deterministic per-client policies (`forbidden`, `needs_approval`, `automatic`) governing simulated response actions in V1.
- **NIS2 & GDPR draft reporting:** Deadline countdowns (24h early warning, 72h notification, 1-month final report, 72h GDPR breach note) with German and English drafts for human review and export.

## Status

Repository initialized. Currently at **Step 1 (Architecture & Data Model Proposal)** awaiting approval before Phase 1 implementation.

## Planned Roadmap

1. **Phase 1:** Project setup, Docker Compose, PostgreSQL RLS, auth & TOTP MFA, roles, client separation tests.
2. **Phase 2:** OCSF-aligned ingestion API and 3-client scenario simulator.
3. **Phase 3:** Deterministic correlation engine, case queue, and case detail UI.
4. **Phase 4:** Read-only AI investigation agent, evidence verification, and prompt-injection tests.
5. **Phase 5:** Policy engine, approval workflow, simulated response actions, and audit log.
6. **Phase 6:** German/English NIS2 & GDPR draft reports and client portal with monthly sign-off.
7. **Phase 7:** Accuracy dashboard, security review, and deployment guide.
8. **Phase 8 (on request):** Read-only Microsoft 365 / Entra ID / Defender connector via Microsoft Graph.
