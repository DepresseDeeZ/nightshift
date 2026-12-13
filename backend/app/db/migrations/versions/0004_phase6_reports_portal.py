"""Phase 6 schema: NIS2/GDPR draft reports and client monthly sign-offs.

Revision ID: 0004_phase6_reports_portal
Revises: 0003_phase4_phase5
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004_phase6_reports_portal"
down_revision: str | Sequence[str] | None = "0003_phase4_phase5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "incident_reports",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "client_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("clients.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "case_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("cases.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("report_type", sa.String(32), nullable=False),
        sa.Column("language", sa.String(4), nullable=False, server_default="de"),
        sa.Column("status", sa.String(24), nullable=False, server_default="draft"),
        sa.Column("is_draft", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("title", sa.String(240), nullable=False),
        sa.Column("content_markdown", sa.Text(), nullable=False),
        sa.Column(
            "content_json",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "created_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("exported_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "report_type IN ('nis2_early_warning', 'nis2_notification', "
            "'nis2_final', 'gdpr_breach')",
            name="ck_incident_reports_type",
        ),
        sa.CheckConstraint("language IN ('de', 'en')", name="ck_incident_reports_lang"),
        sa.CheckConstraint(
            "status IN ('draft', 'in_review', 'exported')", name="ck_incident_reports_status"
        ),
    )
    op.create_index("ix_incident_reports_client_id", "incident_reports", ["client_id"])
    op.create_index("ix_incident_reports_case_id", "incident_reports", ["case_id"])

    op.create_table(
        "monthly_signoffs",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "client_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("clients.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("period_month", sa.String(7), nullable=False),
        sa.Column(
            "summary_json",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "signed_off_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("signed_off_email", sa.String(255), nullable=True),
        sa.Column("signed_off_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("client_id", "period_month", name="uq_monthly_signoff_client_month"),
    )
    op.create_index("ix_monthly_signoffs_client_id", "monthly_signoffs", ["client_id"])

    for table_name in ("incident_reports", "monthly_signoffs"):
        op.execute(f"ALTER TABLE {table_name} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table_name} FORCE ROW LEVEL SECURITY")

    # incident_reports RLS
    op.execute(
        """
        CREATE POLICY incident_reports_select_policy ON incident_reports
        FOR SELECT USING (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            )
            OR (client_id::text = NULLIF(current_setting('app.current_client_id', true), ''))
        );

        CREATE POLICY incident_reports_msp_write_policy ON incident_reports
        FOR INSERT WITH CHECK (
            current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            AND (
                current_setting('app.msp_scope', true) = 'all'
                OR client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
            )
        );

        CREATE POLICY incident_reports_msp_update_policy ON incident_reports
        FOR UPDATE USING (
            current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            AND (
                current_setting('app.msp_scope', true) = 'all'
                OR client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
            )
        ) WITH CHECK (
            current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            AND (
                current_setting('app.msp_scope', true) = 'all'
                OR client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
            )
        );

        CREATE POLICY incident_reports_delete_policy ON incident_reports
        FOR DELETE USING (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        );
        """
    )

    # monthly_signoffs RLS: client_md can sign off for their own company
    op.execute(
        """
        CREATE POLICY monthly_signoffs_select_policy ON monthly_signoffs
        FOR SELECT USING (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            )
            OR (client_id::text = NULLIF(current_setting('app.current_client_id', true), ''))
        );

        CREATE POLICY monthly_signoffs_insert_policy ON monthly_signoffs
        FOR INSERT WITH CHECK (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) = 'msp_admin'
            )
            OR (
                current_setting('app.current_role', true) = 'client_md'
                AND client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
            )
        );

        CREATE POLICY monthly_signoffs_update_policy ON monthly_signoffs
        FOR UPDATE USING (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) = 'msp_admin'
            )
            OR (
                current_setting('app.current_role', true) = 'client_md'
                AND client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
            )
        ) WITH CHECK (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) = 'msp_admin'
            )
            OR (
                current_setting('app.current_role', true) = 'client_md'
                AND client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
            )
        );

        CREATE POLICY monthly_signoffs_delete_policy ON monthly_signoffs
        FOR DELETE USING (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        );
        """
    )

    op.execute(
        "GRANT SELECT, INSERT, UPDATE, DELETE ON incident_reports, monthly_signoffs "
        "TO nightshift_app"
    )


def downgrade() -> None:
    op.execute("REVOKE ALL ON incident_reports, monthly_signoffs FROM nightshift_app")
    op.drop_table("monthly_signoffs")
    op.drop_table("incident_reports")
