"""Phase 1 core schema, PostgreSQL RLS, append-only audit logs, and SECURITY DEFINER helpers.

Revision ID: 0001_phase1_core
Revises:
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001_phase1_core"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute('CREATE EXTENSION IF NOT EXISTS "pgcrypto"')

    op.create_table(
        "clients",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("slug", sa.String(100), nullable=False, unique=True),
        sa.Column("industry", sa.String(120), nullable=False, server_default="Manufacturing"),
        sa.Column("country", sa.String(2), nullable=False, server_default="DE"),
        sa.Column("protected_user_count", sa.Integer(), nullable=False, server_default="100"),
        sa.Column("nis2_regulated", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )

    op.create_table(
        "users",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("email", sa.String(255), nullable=False, unique=True),
        sa.Column("full_name", sa.String(200), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("role", sa.String(32), nullable=False),
        sa.Column(
            "client_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("clients.id", ondelete="RESTRICT"),
            nullable=True,
        ),
        sa.Column("mfa_enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("totp_secret_encrypted", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "role IN ('msp_admin', 'msp_technician', 'client_it_lead', 'client_md')",
            name="ck_users_role_valid",
        ),
        sa.CheckConstraint(
            "("
            "(role IN ('msp_admin', 'msp_technician') AND client_id IS NULL) OR "
            "(role IN ('client_it_lead', 'client_md') AND client_id IS NOT NULL)"
            ")",
            name="ck_users_role_client_scope",
        ),
    )
    op.create_index("ix_users_email", "users", ["email"])
    op.create_index("ix_users_client_id", "users", ["client_id"])

    op.create_table(
        "user_recovery_codes",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("code_hash", sa.String(128), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_user_recovery_codes_user_id", "user_recovery_codes", ["user_id"])

    op.create_table(
        "refresh_sessions",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("token_hash", sa.String(128), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_refresh_sessions_user_id", "refresh_sessions", ["user_id"])

    op.create_table(
        "client_action_policies",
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
        sa.Column("action_type", sa.String(40), nullable=False),
        sa.Column("mode", sa.String(24), nullable=False, server_default="needs_approval"),
        sa.Column(
            "protected_targets",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("client_id", "action_type", name="uq_client_action_policy"),
        sa.CheckConstraint(
            "action_type IN ('end_sessions', 'block_signin', "
            "'disable_mail_rule', 'isolate_device')",
            name="ck_policy_action_type",
        ),
        sa.CheckConstraint(
            "mode IN ('forbidden', 'needs_approval', 'automatic')",
            name="ck_policy_mode",
        ),
    )
    op.create_index("ix_client_action_policies_client_id", "client_action_policies", ["client_id"])

    op.create_table(
        "audit_logs",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("actor_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("actor_email", sa.String(255), nullable=True),
        sa.Column("actor_role", sa.String(32), nullable=True),
        sa.Column(
            "client_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("clients.id", ondelete="RESTRICT"),
            nullable=True,
        ),
        sa.Column("action", sa.String(80), nullable=False),
        sa.Column("target_type", sa.String(64), nullable=False),
        sa.Column("target_id", sa.String(128), nullable=True),
        sa.Column("outcome", sa.String(24), nullable=False, server_default="success"),
        sa.Column("ip_address", sa.String(64), nullable=True),
        sa.Column(
            "details",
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
    )
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"])
    op.create_index("ix_audit_logs_client_created", "audit_logs", ["client_id", "created_at"])

    # Append-only trigger on audit_logs
    op.execute(
        """
        CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
        RETURNS TRIGGER AS $$
        BEGIN
            RAISE EXCEPTION 'audit_logs is append-only: % is forbidden', TG_OP;
        END;
        $$ LANGUAGE plpgsql;

        CREATE TRIGGER trg_audit_logs_immutable
        BEFORE UPDATE OR DELETE ON audit_logs
        FOR EACH ROW
        EXECUTE FUNCTION prevent_audit_log_mutation();
        """
    )

    # Enable & force RLS on all 6 tables
    for table_name in (
        "clients",
        "users",
        "user_recovery_codes",
        "refresh_sessions",
        "client_action_policies",
        "audit_logs",
    ):
        op.execute(f"ALTER TABLE {table_name} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table_name} FORCE ROW LEVEL SECURITY")

    # RLS policies: clients
    op.execute(
        """
        CREATE POLICY clients_select_policy ON clients
        FOR SELECT USING (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            )
            OR (id::text = NULLIF(current_setting('app.current_client_id', true), ''))
        );

        CREATE POLICY clients_admin_write_policy ON clients
        FOR INSERT WITH CHECK (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        );

        CREATE POLICY clients_admin_update_policy ON clients
        FOR UPDATE USING (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        ) WITH CHECK (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        );

        CREATE POLICY clients_admin_delete_policy ON clients
        FOR DELETE USING (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        );
        """
    )

    # RLS policies: users
    op.execute(
        """
        CREATE POLICY users_select_policy ON users
        FOR SELECT USING (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            )
            OR (id::text = NULLIF(current_setting('app.current_user_id', true), ''))
            OR (
                client_id IS NOT NULL
                AND client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
            )
        );

        CREATE POLICY users_admin_insert_policy ON users
        FOR INSERT WITH CHECK (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        );

        CREATE POLICY users_update_policy ON users
        FOR UPDATE USING (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) = 'msp_admin'
            )
            OR (id::text = NULLIF(current_setting('app.current_user_id', true), ''))
        ) WITH CHECK (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) = 'msp_admin'
            )
            OR (id::text = NULLIF(current_setting('app.current_user_id', true), ''))
        );

        CREATE POLICY users_admin_delete_policy ON users
        FOR DELETE USING (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        );
        """
    )

    # RLS policies: user_recovery_codes
    op.execute(
        """
        CREATE POLICY recovery_codes_policy ON user_recovery_codes
        FOR ALL USING (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) = 'msp_admin'
            )
            OR (user_id::text = NULLIF(current_setting('app.current_user_id', true), ''))
        ) WITH CHECK (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) = 'msp_admin'
            )
            OR (user_id::text = NULLIF(current_setting('app.current_user_id', true), ''))
        );
        """
    )

    # RLS policies: refresh_sessions
    op.execute(
        """
        CREATE POLICY refresh_sessions_policy ON refresh_sessions
        FOR ALL USING (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) = 'msp_admin'
            )
            OR (user_id::text = NULLIF(current_setting('app.current_user_id', true), ''))
        ) WITH CHECK (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) = 'msp_admin'
            )
            OR (user_id::text = NULLIF(current_setting('app.current_user_id', true), ''))
        );
        """
    )

    # RLS policies: client_action_policies
    op.execute(
        """
        CREATE POLICY policies_select_policy ON client_action_policies
        FOR SELECT USING (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            )
            OR (client_id::text = NULLIF(current_setting('app.current_client_id', true), ''))
        );

        CREATE POLICY policies_admin_insert_policy ON client_action_policies
        FOR INSERT WITH CHECK (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        );

        CREATE POLICY policies_admin_update_policy ON client_action_policies
        FOR UPDATE USING (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        ) WITH CHECK (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        );

        CREATE POLICY policies_admin_delete_policy ON client_action_policies
        FOR DELETE USING (
            current_setting('app.msp_scope', true) = 'all'
            AND current_setting('app.current_role', true) = 'msp_admin'
        );
        """
    )

    # RLS policies: audit_logs
    op.execute(
        """
        CREATE POLICY audit_logs_select_policy ON audit_logs
        FOR SELECT USING (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            )
            OR (
                client_id IS NOT NULL
                AND client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
            )
        );

        CREATE POLICY audit_logs_insert_policy ON audit_logs
        FOR INSERT WITH CHECK (
            (
                current_setting('app.msp_scope', true) = 'all'
                AND current_setting('app.current_role', true) IN ('msp_admin', 'msp_technician')
            )
            OR (
                client_id IS NOT NULL
                AND client_id::text = NULLIF(current_setting('app.current_client_id', true), '')
            )
        );
        """
    )

    # Narrow SECURITY DEFINER functions for pre-auth lookup & tamper-proof audit logging
    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_lookup_user_by_email(p_email TEXT)
        RETURNS TABLE (
            id UUID,
            email VARCHAR(255),
            full_name VARCHAR(200),
            password_hash TEXT,
            role VARCHAR(32),
            client_id UUID,
            mfa_enabled BOOLEAN,
            totp_secret_encrypted TEXT,
            is_active BOOLEAN
        )
        SECURITY DEFINER
        SET search_path = public, pg_temp
        AS $$
        BEGIN
            RETURN QUERY
            SELECT
                u.id, u.email, u.full_name, u.password_hash, u.role,
                u.client_id, u.mfa_enabled, u.totp_secret_encrypted, u.is_active
            FROM users u
            WHERE lower(u.email) = lower(p_email)
            LIMIT 1;
        END;
        $$ LANGUAGE plpgsql;

        CREATE OR REPLACE FUNCTION fn_lookup_user_by_id(p_user_id UUID)
        RETURNS TABLE (
            id UUID,
            email VARCHAR(255),
            full_name VARCHAR(200),
            password_hash TEXT,
            role VARCHAR(32),
            client_id UUID,
            mfa_enabled BOOLEAN,
            totp_secret_encrypted TEXT,
            is_active BOOLEAN
        )
        SECURITY DEFINER
        SET search_path = public, pg_temp
        AS $$
        BEGIN
            RETURN QUERY
            SELECT
                u.id, u.email, u.full_name, u.password_hash, u.role,
                u.client_id, u.mfa_enabled, u.totp_secret_encrypted, u.is_active
            FROM users u
            WHERE u.id = p_user_id
            LIMIT 1;
        END;
        $$ LANGUAGE plpgsql;

        CREATE OR REPLACE FUNCTION fn_lookup_refresh_session(p_token_hash TEXT)
        RETURNS TABLE (
            id UUID,
            user_id UUID,
            expires_at TIMESTAMPTZ,
            revoked_at TIMESTAMPTZ
        )
        SECURITY DEFINER
        SET search_path = public, pg_temp
        AS $$
        BEGIN
            RETURN QUERY
            SELECT rs.id, rs.user_id, rs.expires_at, rs.revoked_at
            FROM refresh_sessions rs
            WHERE rs.token_hash = p_token_hash
            LIMIT 1;
        END;
        $$ LANGUAGE plpgsql;

        CREATE OR REPLACE FUNCTION fn_revoke_refresh_session(p_session_id UUID)
        RETURNS VOID
        SECURITY DEFINER
        SET search_path = public, pg_temp
        AS $$
        BEGIN
            UPDATE refresh_sessions
            SET revoked_at = now()
            WHERE id = p_session_id AND revoked_at IS NULL;
        END;
        $$ LANGUAGE plpgsql;

        CREATE OR REPLACE FUNCTION fn_write_audit_log(
            p_actor_user_id UUID,
            p_actor_email TEXT,
            p_actor_role TEXT,
            p_client_id UUID,
            p_action TEXT,
            p_target_type TEXT,
            p_target_id TEXT,
            p_outcome TEXT,
            p_ip_address TEXT,
            p_details JSONB
        )
        RETURNS UUID
        SECURITY DEFINER
        SET search_path = public, pg_temp
        AS $$
        DECLARE
            v_id UUID;
            v_role TEXT := current_setting('app.current_role', true);
            v_client TEXT := NULLIF(current_setting('app.current_client_id', true), '');
        BEGIN
            IF v_role IN ('client_it_lead', 'client_md') THEN
                IF p_client_id IS NULL OR v_client IS NULL OR p_client_id::text <> v_client THEN
                    RAISE EXCEPTION 'cross-tenant audit write denied';
                END IF;
            END IF;

            INSERT INTO audit_logs (
                actor_user_id, actor_email, actor_role, client_id,
                action, target_type, target_id, outcome, ip_address, details
            ) VALUES (
                p_actor_user_id, p_actor_email, p_actor_role, p_client_id,
                p_action, p_target_type, p_target_id, p_outcome, p_ip_address,
                COALESCE(p_details, '{}'::jsonb)
            )
            RETURNING id INTO v_id;

            RETURN v_id;
        END;
        $$ LANGUAGE plpgsql;
        """
    )

    # Grants to non-superuser nightshift_app
    op.execute(
        """
        GRANT SELECT, INSERT, UPDATE, DELETE ON
            clients, users, user_recovery_codes, refresh_sessions, client_action_policies
        TO nightshift_app;

        GRANT SELECT, INSERT ON audit_logs TO nightshift_app;

        GRANT EXECUTE ON FUNCTION
            fn_lookup_user_by_email(TEXT),
            fn_lookup_user_by_id(UUID),
            fn_lookup_refresh_session(TEXT),
            fn_revoke_refresh_session(UUID),
            fn_write_audit_log(UUID, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB)
        TO nightshift_app;
        """
    )


def downgrade() -> None:
    op.execute("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM nightshift_app")
    op.execute(
        "DROP FUNCTION IF EXISTS "
        "fn_write_audit_log(UUID, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB)"
    )
    op.execute("DROP FUNCTION IF EXISTS fn_revoke_refresh_session(UUID)")
    op.execute("DROP FUNCTION IF EXISTS fn_lookup_refresh_session(TEXT)")
    op.execute("DROP FUNCTION IF EXISTS fn_lookup_user_by_id(UUID)")
    op.execute("DROP FUNCTION IF EXISTS fn_lookup_user_by_email(TEXT)")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs")
    op.execute("DROP FUNCTION IF EXISTS prevent_audit_log_mutation()")

    op.drop_index("ix_audit_logs_client_created", table_name="audit_logs")
    op.drop_index("ix_audit_logs_action", table_name="audit_logs")
    op.drop_table("audit_logs")
    op.drop_index("ix_client_action_policies_client_id", table_name="client_action_policies")
    op.drop_table("client_action_policies")
    op.drop_index("ix_refresh_sessions_user_id", table_name="refresh_sessions")
    op.drop_table("refresh_sessions")
    op.drop_index("ix_user_recovery_codes_user_id", table_name="user_recovery_codes")
    op.drop_table("user_recovery_codes")
    op.drop_index("ix_users_client_id", table_name="users")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
    op.drop_table("clients")
