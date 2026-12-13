"""Phase 4 & 5 schema: AI investigations and policy-governed simulated action requests.

Revision ID: 0003_phase4_phase5
Revises: 0002_phase2_phase3
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003_phase4_phase5"
down_revision: str | Sequence[str] | None = "0002_phase2_phase3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "investigations",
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
        sa.Column("provider", sa.String(40), nullable=False),
        sa.Column("model", sa.String(80), nullable=False),
        sa.Column("verdict", sa.String(24), nullable=True),
        sa.Column("confidence", sa.Float(), nullable=True),
        sa.Column("summary", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "timeline", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")
        ),
        sa.Column(
            "claims", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")
        ),
        sa.Column(
            "recommended_actions",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "reasoning_steps",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "tool_trace",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "prompt_injection_detected",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column("validation_status", sa.String(24), nullable=False),
        sa.Column("validation_error", sa.Text(), nullable=True),
        sa.Column(
            "token_usage", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")
        ),
        sa.Column("cost_usd", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("duration_ms", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "verdict IS NULL OR verdict IN ('malicious', 'suspicious', 'harmless', 'unsure')",
            name="ck_investigations_verdict",
        ),
        sa.CheckConstraint(
            "validation_status IN ('valid', 'rejected', 'provider_error')",
            name="ck_investigations_validation_status",
        ),
    )
    op.create_index("ix_investigations_client_id", "investigations", ["client_id"])
    op.create_index("ix_investigations_case_id", "investigations", ["case_id"])

    op.create_table(
        "action_requests",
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
            "investigation_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("investigations.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("action_type", sa.String(40), nullable=False),
        sa.Column("target", sa.String(255), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column(
            "evidence_event_ids",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("policy_mode_snapshot", sa.String(24), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("is_simulated", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("requested_by", sa.String(128), nullable=False),
        sa.Column(
            "decided_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("decision_note", sa.Text(), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("executed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "execution_result",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "action_type IN ('end_sessions', 'block_signin', "
            "'disable_mail_rule', 'isolate_device')",
            name="ck_action_requests_type",
        ),
        sa.CheckConstraint(
            "policy_mode_snapshot IN ('forbidden', 'needs_approval', 'automatic')",
            name="ck_action_requests_policy_mode",
        ),
        sa.CheckConstraint(
            "status IN ('blocked_by_policy', 'pending_approval', "
            "'approved', 'rejected', 'executed_simulated')",
            name="ck_action_requests_status",
        ),
    )
    op.create_index("ix_action_requests_client_id", "action_requests", ["client_id"])
    op.create_index("ix_action_requests_case_id", "action_requests", ["case_id"])

    for table_name in ("investigations", "action_requests"):
        op.execute(f"ALTER TABLE {table_name} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table_name} FORCE ROW LEVEL SECURITY")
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

    op.execute(
        "GRANT SELECT, INSERT, UPDATE, DELETE ON investigations, action_requests TO nightshift_app"
    )


def downgrade() -> None:
    op.execute("REVOKE ALL ON investigations, action_requests FROM nightshift_app")
    op.drop_table("action_requests")
    op.drop_table("investigations")
