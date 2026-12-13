"""Phase 8 schema: read-only Microsoft 365 / Entra ID / Defender connector.

Revision ID: 0005_phase8_m365_connector
Revises: 0004_phase6_reports_portal
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0005_phase8_m365_connector"
down_revision: str | Sequence[str] | None = "0004_phase6_reports_portal"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "client_connectors",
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
        sa.Column("provider", sa.String(40), nullable=False, server_default="microsoft_graph"),
        sa.Column("display_name", sa.String(160), nullable=False),
        sa.Column("mode", sa.String(16), nullable=False, server_default="dry_run"),
        sa.Column("tenant_id", sa.String(128), nullable=False),
        sa.Column("azure_client_id", sa.String(128), nullable=False),
        sa.Column("client_secret_encrypted", sa.Text(), nullable=True),
        sa.Column(
            "scopes",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text('\'["SecurityAlert.Read.All", "AuditLog.Read.All"]\'::jsonb'),
        ),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_sync_status", sa.String(24), nullable=False, server_default="never"),
        sa.Column("last_sync_error", sa.Text(), nullable=True),
        sa.Column("last_event_cursor", sa.DateTime(timezone=True), nullable=True),
        sa.Column("total_events_ingested", sa.Integer(), nullable=False, server_default="0"),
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
        sa.UniqueConstraint("client_id", "provider", name="uq_client_connectors_client_provider"),
        sa.CheckConstraint("provider IN ('microsoft_graph')", name="ck_client_connectors_provider"),
        sa.CheckConstraint("mode IN ('dry_run', 'live')", name="ck_client_connectors_mode"),
    )
    op.create_index("ix_client_connectors_client_id", "client_connectors", ["client_id"])

    op.execute("ALTER TABLE client_connectors ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE client_connectors FORCE ROW LEVEL SECURITY")
    op.execute(
        """
        CREATE POLICY client_connectors_select_policy ON client_connectors
        FOR SELECT USING (
            current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            AND (
                current_setting('app.msp_scope', true) = 'all'
                OR client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
            )
        );

        CREATE POLICY client_connectors_insert_policy ON client_connectors
        FOR INSERT WITH CHECK (
            current_setting('app.current_role', true) = 'msp_admin'
            AND (
                current_setting('app.msp_scope', true) = 'all'
                OR client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
            )
        );

        CREATE POLICY client_connectors_update_policy ON client_connectors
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

        CREATE POLICY client_connectors_delete_policy ON client_connectors
        FOR DELETE USING (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        );
        """
    )
    op.execute(
        "GRANT SELECT, INSERT, UPDATE, DELETE ON client_connectors TO nightshift_app"
    )


def downgrade() -> None:
    op.execute("REVOKE ALL ON client_connectors FROM nightshift_app")
    op.drop_table("client_connectors")
