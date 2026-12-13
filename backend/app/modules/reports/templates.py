from datetime import datetime
from typing import Any

from app.db.models import ActionRequest, Case, Client, Investigation, SecurityEvent

REPORT_LABELS = {
    "nis2_early_warning": {
        "de": "ENTWURF — NIS2-Frühmeldung (24 Stunden, BSIG § 32)",
        "en": "DRAFT — NIS2 Early Warning (24 hours, BSIG § 32)",
    },
    "nis2_notification": {
        "de": "ENTWURF — NIS2-Vorfallmeldung (72 Stunden, BSIG § 32)",
        "en": "DRAFT — NIS2 Incident Notification (72 hours, BSIG § 32)",
    },
    "nis2_final": {
        "de": "ENTWURF — NIS2-Abschlussbericht (1 Monat, BSIG § 32)",
        "en": "DRAFT — NIS2 Final Report (1 month, BSIG § 32)",
    },
    "gdpr_breach": {
        "de": "ENTWURF — Meldung einer Datenschutzverletzung (Art. 33 DSGVO, 72 Stunden)",
        "en": "DRAFT — Personal Data Breach Notification (Art. 33 GDPR, 72 hours)",
    },
}


def render_report_draft(
    *,
    report_type: str,
    language: str,
    client: Client,
    case: Case,
    investigation: Investigation | None,
    actions: list[ActionRequest],
    events: list[SecurityEvent],
    due_at: datetime | None,
) -> tuple[str, str, dict[str, Any]]:
    label = REPORT_LABELS[report_type][language]
    title = f"{label} — {case.case_number} ({client.name})"
    due_str = due_at.isoformat() if due_at else "N/A"
    verdict = investigation.verdict if investigation else "pending_human_review"
    summary_text = investigation.summary if investigation else case.summary

    event_lines = [
        f"- `{ev.id}` | {ev.event_time.isoformat()} | {ev.event_type} (sev {ev.severity_id})"
        for ev in events[:20]
    ]
    action_lines = [
        f"- {a.action_type} on `{a.target}` — status: `{a.status}` "
        f"(simulated: {a.is_simulated})"
        for a in actions
    ]

    if language == "de":
        md = "\n".join(
            [
                f"# {title}",
                "",
                "> **ENTWURF / NICHT EINGEREICHT:** Dieses Dokument ist ein automatisch "
                "vorbereiteter Entwurf. NightShift übermittelt niemals Meldungen an das BSI "
                "oder eine Datenschutzaufsichtsbehörde. Eine menschliche Prüfung, Ergänzung "
                "und manuelle Einreichung ist erforderlich.",
                "",
                "## 1. Betroffenes Unternehmen & Meldefrist",
                f"- **Unternehmen:** {client.name} ({client.industry}, {client.country})",
                f"- **Fallnummer:** {case.case_number}",
                f"- **Schweregrad:** {case.severity.upper()}",
                f"- **Kenntniserlangung:** "
                f"{case.awareness_at.isoformat() if case.awareness_at else 'Offen'}",
                f"- **Frist:** {due_str}",
                "",
                "## 2. Sachverhalt & Erste Bewertung",
                f"- **Titel:** {case.title}",
                f"- **Bewertung (KI-gestützt, verifiziert):** {verdict}",
                f"- **Zusammenfassung:** {summary_text}",
                "",
                "## 3. Ergriffene Maßnahmen (V1 simuliert)",
                *(action_lines or ["- Keine automatisierten oder genehmigten Maßnahmen erfasst."]),
                "",
                "## 4. Beweismittel & Ereignis-IDs",
                *(event_lines or ["- Keine Ereignisse verknüpft."]),
            ]
        )
    else:
        md = "\n".join(
            [
                f"# {title}",
                "",
                "> **DRAFT / NOT SUBMITTED:** This document is an automated draft prepared for "
                "human review. NightShift never submits notifications to the BSI or any data "
                "protection authority. A responsible human must review, edit, and submit manually.",
                "",
                "## 1. Affected Organization & Statutory Deadline",
                f"- **Organization:** {client.name} ({client.industry}, {client.country})",
                f"- **Case Number:** {case.case_number}",
                f"- **Severity:** {case.severity.upper()}",
                f"- **Time of Awareness:** "
                f"{case.awareness_at.isoformat() if case.awareness_at else 'Open'}",
                f"- **Deadline:** {due_str}",
                "",
                "## 2. Incident Summary & Assessment",
                f"- **Title:** {case.title}",
                f"- **Assessment:** {verdict}",
                f"- **Summary:** {summary_text}",
                "",
                "## 3. Containment & Response Actions (V1 Simulated)",
                *(action_lines or ["- No automated or approved actions recorded."]),
                "",
                "## 4. Linked Evidence Event IDs",
                *(event_lines or ["- No events linked."]),
            ]
        )

    content_json: dict[str, Any] = {
        "is_draft": True,
        "never_auto_submitted": True,
        "report_type": report_type,
        "language": language,
        "client_name": client.name,
        "case_number": case.case_number,
        "severity": case.severity,
        "verdict": verdict,
        "due_at": due_str,
        "evidence_event_ids": [str(ev.id) for ev in events],
    }
    return title, md, content_json
