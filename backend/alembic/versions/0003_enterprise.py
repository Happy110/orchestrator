"""0003 — enterprise features: job priority/tags/sla, audit_logs, api_keys.

Revision ID: 0003
Revises: 0002
Create Date: 2026-11-28
"""

from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── jobs: add priority, tags, sla_seconds ──
    with op.batch_alter_table("jobs") as batch:
        batch.add_column(sa.Column("priority",    sa.Integer(), nullable=False, server_default="3"))
        batch.add_column(sa.Column("tags",        sa.Text(),    nullable=True))
        batch.add_column(sa.Column("sla_seconds", sa.Integer(), nullable=True))

    # ── audit_logs ──
    op.create_table(
        "audit_logs",
        sa.Column("id",            sa.Integer(),    primary_key=True),
        sa.Column("timestamp",     sa.String(32),   nullable=False),
        sa.Column("action",        sa.String(100),  nullable=False),
        sa.Column("resource_type", sa.String(50),   nullable=True),
        sa.Column("resource_id",   sa.String(100),  nullable=True),
        sa.Column("resource_name", sa.String(255),  nullable=True),
        sa.Column("actor",         sa.String(100),  nullable=False, server_default="system"),
        sa.Column("details",       sa.Text(),       nullable=True),
        sa.Column("ip_address",    sa.String(45),   nullable=True),
        sa.Column("status",        sa.String(20),   nullable=False, server_default="ok"),
    )
    op.create_index("ix_audit_logs_timestamp",     "audit_logs", ["timestamp"])
    op.create_index("ix_audit_logs_action",        "audit_logs", ["action"])
    op.create_index("ix_audit_logs_resource_type", "audit_logs", ["resource_type"])
    op.create_index("ix_audit_logs_resource",      "audit_logs", ["resource_type", "resource_id"])

    # ── api_keys ──
    op.create_table(
        "api_keys",
        sa.Column("id",           sa.Integer(),    primary_key=True),
        sa.Column("name",         sa.String(255),  nullable=False),
        sa.Column("key_prefix",   sa.String(10),   nullable=False),
        sa.Column("key_hash",     sa.String(64),   nullable=False, unique=True),
        sa.Column("description",  sa.Text(),       nullable=True),
        sa.Column("is_active",    sa.Boolean(),    nullable=False, server_default="1"),
        sa.Column("permissions",  sa.String(500),  nullable=False, server_default="jobs:run,jobs:read"),
        sa.Column("last_used_at", sa.String(32),   nullable=True),
        sa.Column("expires_at",   sa.String(32),   nullable=True),
        sa.Column("created_at",   sa.String(32),   nullable=False, server_default=""),
        sa.Column("updated_at",   sa.String(32),   nullable=False, server_default=""),
    )
    op.create_index("ix_api_keys_key_hash", "api_keys", ["key_hash"], unique=True)


def downgrade() -> None:
    op.drop_table("api_keys")
    op.drop_table("audit_logs")
    with op.batch_alter_table("jobs") as batch:
        batch.drop_column("sla_seconds")
        batch.drop_column("tags")
        batch.drop_column("priority")
