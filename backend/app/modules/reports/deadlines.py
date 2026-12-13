from datetime import UTC, datetime, timedelta
from typing import Any


def compute_case_deadlines(
    awareness_at: datetime, *, gdpr_possible_breach: bool
) -> list[dict[str, Any]]:
    now = datetime.now(UTC)
    base = awareness_at if awareness_at.tzinfo else awareness_at.replace(tzinfo=UTC)

    early_due = base + timedelta(hours=24)
    notif_due = base + timedelta(hours=72)
    final_due = notif_due + timedelta(days=30)

    specs = [
        (
            "nis2_early_warning",
            "NIS2 Frühmeldung (24 Stunden, BSIG § 32)",
            "NIS2 Early Warning (24 hours, BSIG § 32)",
            early_due,
        ),
        (
            "nis2_notification",
            "NIS2 Vorfallmeldung (72 Stunden, BSIG § 32)",
            "NIS2 Incident Notification (72 hours, BSIG § 32)",
            notif_due,
        ),
        (
            "nis2_final",
            "NIS2 Abschlussbericht (1 Monat nach Meldung, BSIG § 32)",
            "NIS2 Final Report (1 month after notification, BSIG § 32)",
            final_due,
        ),
    ]

    if gdpr_possible_breach:
        specs.append(
            (
                "gdpr_breach",
                "DSGVO Datenschutzverletzung (72 Stunden, Art. 33 DSGVO)",
                "GDPR Personal Data Breach Notification (72 hours, Art. 33 GDPR)",
                notif_due,
            )
        )

    deadlines: list[dict[str, Any]] = []
    for report_type, label_de, label_en, due_at in specs:
        remaining = int((due_at - now).total_seconds())
        deadlines.append(
            {
                "report_type": report_type,
                "label_de": label_de,
                "label_en": label_en,
                "due_at": due_at,
                "remaining_seconds": remaining,
                "is_overdue": remaining < 0,
            }
        )
    return deadlines
