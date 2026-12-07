"""Make execution.job_id nullable (SET NULL on job delete) and add job_name_snapshot.

Revision ID: 0005
Revises: 0004
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def _column_exists(table: str, column: str) -> bool:
    """Check if a column already exists (handles partial prior runs)."""
    bind = op.get_bind()
    result = bind.execute(sa.text(f"PRAGMA table_info({table})"))
    return any(row[1] == column for row in result)


def upgrade() -> None:
    # Add job_name_snapshot only if it doesn't exist yet (idempotent)
    if not _column_exists("executions", "job_name_snapshot"):
        op.add_column("executions", sa.Column("job_name_snapshot", sa.String(255), nullable=True))

    # Recreate the executions table via batch to:
    #   - make job_id nullable
    #   - change FK ondelete to SET NULL
    # batch_alter_table handles SQLite's lack of ALTER COLUMN / DROP CONSTRAINT.
    with op.batch_alter_table("executions", schema=None) as batch_op:
        batch_op.alter_column(
            "job_id",
            existing_type=sa.Integer(),
            nullable=True,
        )
        # SQLite ignores named FK constraints; just recreate without drop.
        # On PostgreSQL the batch op will drop + recreate automatically.
        batch_op.create_foreign_key(
            "fk_executions_job_id",
            "jobs",
            ["job_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    with op.batch_alter_table("executions", schema=None) as batch_op:
        batch_op.alter_column(
            "job_id",
            existing_type=sa.Integer(),
            nullable=False,
        )
        batch_op.create_foreign_key(
            "fk_executions_job_id_cascade",
            "jobs",
            ["job_id"],
            ["id"],
            ondelete="CASCADE",
        )
    if _column_exists("executions", "job_name_snapshot"):
        op.drop_column("executions", "job_name_snapshot")
