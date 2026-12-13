"""Phase 2 & 3 schema: OCSF events, simulator, correlation, cases, comments, feedback, and jobs.

Revision ID: 0002_phase2_phase3
Revises: 0001_phase1_core
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002_phase2_phase3"
down_revision: str | Sequence[str] | None = "0001_phase1_core"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE SEQUENCE case_number_seq START WITH 1 INCREMENT BY 1")
    op.execute("GRANT USAGE, SELECT ON SEQUENCE case_number_seq TO nightshift_app")

    op.create_table(
        "security_events",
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
        sa.Column("external_event_id", sa.String(160), nullable=False),
        sa.Column("source_provider", sa.String(64), nullable=False, server_default="simulator"),
        sa.Column("ocsf_version", sa.String(16), nullable=False, server_default="1.3.0"),
        sa.Column("category_uid", sa.Integer(), nullable=False),
        sa.Column("class_uid", sa.Integer(), nullable=False),
        sa.Column("activity_id", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("event_type", sa.String(32), nullable=False),
        sa.Column("severity_id", sa.Integer(), nullable=False),
        sa.Column("event_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("actor_email", sa.String(255), nullable=True),
        sa.Column("device_id", sa.String(128), nullable=True),
        sa.Column("src_ip", sa.String(64), nullable=True),
        sa.Column(
            "actor", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")
        ),
        sa.Column(
            "device", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")
        ),
        sa.Column(
            "resource", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")
        ),
        sa.Column(
            "src_endpoint",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "raw_data", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")
        ),
        sa.Column(
            "ingested_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint(
            "client_id", "source_provider", "external_event_id", name="uq_event_external"
        ),
        sa.CheckConstraint(
            "event_type IN ('sign_in', 'mfa_prompt', 'mailbox_rule', "
            "'file_access', 'endpoint_alert')",
            name="ck_security_events_type",
        ),
        sa.CheckConstraint("severity_id BETWEEN 1 AND 5", name="ck_security_events_severity"),
    )
    op.create_index(
        "ix_security_events_client_time", "security_events", ["client_id", "event_time"]
    )
    op.create_index("ix_security_events_actor", "security_events", ["client_id", "actor_email"])
    op.create_index("ix_security_events_device", "security_events", ["client_id", "device_id"])

    op.create_table(
        "simulator_scenarios",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("code", sa.String(64), nullable=False, unique=True),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("category", sa.String(64), nullable=False),
        sa.Column("expected_verdict", sa.String(24), nullable=False),
        sa.Column(
            "expected_actions",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "is_prompt_injection", sa.Boolean(), nullable=False, server_default=sa.text("false")
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "expected_verdict IN ('malicious', 'suspicious', 'harmless')",
            name="ck_sim_expected_verdict",
        ),
    )

    op.create_table(
        "cases",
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
        sa.Column("case_number", sa.String(32), nullable=False, unique=True),
        sa.Column("title", sa.String(240), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False, server_default=""),
        sa.Column("correlation_key", sa.String(200), nullable=False),
        sa.Column("rule_code", sa.String(64), nullable=False),
        sa.Column("severity", sa.String(16), nullable=False),
        sa.Column("business_impact", sa.Integer(), nullable=False, server_default="50"),
        sa.Column("priority_score", sa.Integer(), nullable=False, server_default="50"),
        sa.Column("status", sa.String(24), nullable=False, server_default="open"),
        sa.Column("ai_status", sa.String(24), nullable=False, server_default="pending"),
        sa.Column(
            "assigned_to",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("primary_actor", sa.String(255), nullable=True),
        sa.Column("primary_device", sa.String(128), nullable=True),
        sa.Column(
            "is_potentially_reportable",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column("awareness_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "gdpr_possible_breach", sa.Boolean(), nullable=False, server_default=sa.text("false")
        ),
        sa.Column("first_event_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_event_at", sa.DateTime(timezone=True), nullable=False),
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
            "severity IN ('low', 'medium', 'high', 'critical')", name="ck_cases_severity"
        ),
        sa.CheckConstraint("business_impact BETWEEN 1 AND 100", name="ck_cases_business_impact"),
        sa.CheckConstraint(
            "status IN ('open', 'investigating', 'needs_human', "
            "'contained', 'resolved', 'false_positive')",
            name="ck_cases_status",
        ),
        sa.CheckConstraint(
            "ai_status IN ('pending', 'running', 'completed', 'failed', 'skipped')",
            name="ck_cases_ai_status",
        ),
    )
    op.create_index("ix_cases_priority", "cases", ["priority_score", "last_event_at"])
    op.create_index("ix_cases_client_corr", "cases", ["client_id", "correlation_key"])

    op.create_table(
        "simulator_runs",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "scenario_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("simulator_scenarios.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "client_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("clients.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "event_ids",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "case_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("cases.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )

    op.create_table(
        "case_events",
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
        sa.Column(
            "event_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("security_events.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "added_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("case_id", "event_id", name="uq_case_event"),
    )
    op.create_index("ix_case_events_case_id", "case_events", ["case_id"])
    op.create_index("ix_case_events_event_id", "case_events", ["event_id"])

    op.create_table(
        "case_comments",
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
        sa.Column(
            "author_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("author_email", sa.String(255), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column(
            "is_client_visible", sa.Boolean(), nullable=False, server_default=sa.text("false")
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_case_comments_case_id", "case_comments", ["case_id"])

    op.create_table(
        "case_feedback",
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
        sa.Column(
            "reviewer_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("decision", sa.String(16), nullable=False),
        sa.Column("corrected_verdict", sa.String(24), nullable=True),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("decision IN ('agree', 'disagree')", name="ck_case_feedback_decision"),
        sa.CheckConstraint(
            "corrected_verdict IS NULL OR "
            "corrected_verdict IN ('malicious', 'suspicious', 'harmless', 'unsure')",
            name="ck_case_feedback_verdict",
        ),
    )
    op.create_index("ix_case_feedback_case_id", "case_feedback", ["case_id"])

    op.create_table(
        "jobs",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("job_type", sa.String(64), nullable=False),
        sa.Column(
            "client_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("clients.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "payload", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")
        ),
        sa.Column("status", sa.String(24), nullable=False, server_default="pending"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("max_attempts", sa.Integer(), nullable=False, server_default="3"),
        sa.Column(
            "run_after",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("last_error", sa.Text(), nullable=True),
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
            "status IN ('pending', 'processing', 'completed', 'failed', 'dead')",
            name="ck_jobs_status",
        ),
    )
    op.create_index("ix_jobs_poll", "jobs", ["status", "run_after", "created_at"])

    # Enable & force RLS on all 8 tables
    for table_name in (
        "security_events",
        "simulator_scenarios",
        "simulator_runs",
        "cases",
        "case_events",
        "case_comments",
        "case_feedback",
        "jobs",
    ):
        op.execute(f"ALTER TABLE {table_name} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table_name} FORCE ROW LEVEL SECURITY")

    # Standard client-scoped RLS for security_events, cases, case_events, case_feedback
    for table_name in ("security_events", "cases", "case_events", "case_feedback"):
        op.execute(
            f"""
            CREATE POLICY {table_name}_select_policy ON {table_name}
            FOR SELECT USING (
                (
                    current_setting('app.msp_scope', true) = 'all'
                    AND current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
                )
                OR (client_id::text = NULLIF(current_setting('app.current_client_id', true), ''))
            );

            CREATE POLICY {table_name}_insert_policy ON {table_name}
            FOR INSERT WITH CHECK (
                current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
                AND (
                    current_setting('app.msp_scope', true) = 'all'
                    OR client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
                )
            );

            CREATE POLICY {table_name}_update_policy ON {table_name}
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

            CREATE POLICY {table_name}_delete_policy ON {table_name}
            FOR DELETE USING (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) = 'msp_admin'
            );
            """
        )

    # case_comments: internal MSP notes hidden from clients
    op.execute(
        """
        CREATE POLICY case_comments_select_policy ON case_comments
        FOR SELECT USING (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            )
            OR (
                client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
                AND is_client_visible = TRUE
            )
        );

        CREATE POLICY case_comments_insert_policy ON case_comments
        FOR INSERT WITH CHECK (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            )
            OR (
                client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
                AND is_client_visible = TRUE
            )
        );

        CREATE POLICY case_comments_admin_mod_policy ON case_comments
        FOR DELETE USING (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        );
        """
    )

    # simulator_scenarios & simulator_runs: ground truth strictly restricted to MSP msp_scope='all'
    for table_name in ("simulator_scenarios", "simulator_runs"):
        op.execute(
            f"""
            CREATE POLICY {table_name}_msp_only_policy ON {table_name}
            FOR ALL USING (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            ) WITH CHECK (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            );
            """
        )

    # jobs: MSP roles (all or single-client worker)
    op.execute(
        """
        CREATE POLICY jobs_msp_policy ON jobs
        FOR ALL USING (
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
        """
    )

    op.execute(
        """
        GRANT SELECT, INSERT, UPDATE, DELETE ON
            security_events, simulator_scenarios, simulator_runs,
            cases, case_events, case_comments, case_feedback, jobs
        TO nightshift_app;
        """
    )


def downgrade() -> None:
    op.execute(
        "REVOKE ALL ON security_events, simulator_scenarios, simulator_runs, "
        "cases, case_events, case_comments, case_feedback, jobs FROM nightshift_app"
    )
    for table_name in (
        "jobs",
        "case_feedback",
        "case_comments",
        "case_events",
        "simulator_runs",
        "cases",
        "simulator_scenarios",
        "security_events",
    ):
        op.drop_table(table_name)
    op.execute("DROP SEQUENCE IF EXISTS case_number_seq")
