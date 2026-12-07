"""Add node_results JSON column to workflow_executions.

Stores per-node execution data for control-flow nodes (if, switch, fail,
foreach, until, filter, validate, set_var, derive).

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-07
"""

from alembic import op
import sqlalchemy as sa

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "workflow_executions",
        sa.Column("node_results", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("workflow_executions", "node_results")
