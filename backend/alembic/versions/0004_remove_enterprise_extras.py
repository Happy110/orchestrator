"""0004 — remove job enterprise fields and api_keys table.

Revision ID: 0004
Revises: 0003
Create Date: 2026-11-28
"""

from alembic import op
import sqlalchemy as sa

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Remove priority, tags, sla_seconds from jobs
    with op.batch_alter_table("jobs") as batch:
        batch.drop_column("priority")
        batch.drop_column("tags")
        batch.drop_column("sla_seconds")

    # Drop api_keys table
    op.drop_table("api_keys")


def downgrade() -> None:
    op.create_table(
        "api_keys",
        sa.Column("id",           sa.Integer(),   primary_key=True),
        sa.Column("name",         sa.String(255), nullable=False),
        sa.Column("key_prefix",   sa.String(10),  nullable=False),
        sa.Column("key_hash",     sa.String(64),  nullable=False, unique=True),
        sa.Column("description",  sa.Text(),      nullable=True),
        sa.Column("is_active",    sa.Boolean(),   nullable=False, server_default="1"),
        sa.Column("permissions",  sa.String(500), nullable=False, server_default="jobs:run,jobs:read"),
        sa.Column("last_used_at", sa.String(32),  nullable=True),
        sa.Column("expires_at",   sa.String(32),  nullable=True),
        sa.Column("created_at",   sa.String(32),  nullable=False, server_default=""),
        sa.Column("updated_at",   sa.String(32),  nullable=False, server_default=""),
    )
    with op.batch_alter_table("jobs") as batch:
        batch.add_column(sa.Column("priority",    sa.Integer(), nullable=False, server_default="3"))
        batch.add_column(sa.Column("tags",        sa.Text(),    nullable=True))
        batch.add_column(sa.Column("sla_seconds", sa.Integer(), nullable=True))
