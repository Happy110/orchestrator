"""Workflow conditional nodes support.

No table schema changes — workflow definition (nodes/edges with condition,
source_handle, config) is stored as JSON inside the existing `definition`
column. This migration simply advances the Alembic chain.

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-07
"""

from alembic import op  # noqa: F401

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # No DDL changes — conditional routing is stored in the JSON definition field.
    pass


def downgrade() -> None:
    pass
