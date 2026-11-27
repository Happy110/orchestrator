"""initial schema: jobs, variables, workflows, schedules, workflow executions, executions

Revision ID: 0001
Revises:
Create Date: 2026-11-27 17:16:57

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def json_type() -> sa.types.TypeEngine:
    """JSON on SQLite, JSONB on PostgreSQL (mirrors app.models.mixins.JSONType)."""
    return sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")


def enum_type(name: str, *values: str) -> sa.Enum:
    """Non-native enum stored as VARCHAR(32) (mirrors app.models.mixins.enum_type)."""
    return sa.Enum(*values, name=name, native_enum=False, length=32)


EXECUTION_STATUSES = ("pending", "running", "success", "failed", "cancelled")


def upgrade() -> None:
    op.create_table(
        "jobs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column(
            "job_type",
            enum_type("job_type", "shell", "python", "command", "powershell", "batch"),
            nullable=False,
        ),
        sa.Column("command", sa.Text(), nullable=True),
        sa.Column("script_path", sa.String(length=1024), nullable=True),
        sa.Column("working_dir", sa.String(length=1024), nullable=True),
        sa.Column("env_vars", json_type(), nullable=False),
        sa.Column("project", sa.String(length=100), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("timeout", sa.Integer(), nullable=True),
        sa.Column("max_retries", sa.Integer(), nullable=False),
        sa.Column("retry_delay", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_jobs")),
    )
    op.create_index(op.f("ix_jobs_is_active"), "jobs", ["is_active"], unique=False)
    op.create_index(op.f("ix_jobs_job_type"), "jobs", ["job_type"], unique=False)
    op.create_index(op.f("ix_jobs_name"), "jobs", ["name"], unique=True)
    op.create_index(op.f("ix_jobs_project"), "jobs", ["project"], unique=False)

    op.create_table(
        "variables",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("value", sa.Text(), nullable=False),
        sa.Column(
            "var_type",
            enum_type("variable_type", "string", "integer", "boolean", "json", "secret"),
            nullable=False,
        ),
        sa.Column("scope", enum_type("variable_scope", "global", "project"), nullable=False),
        sa.Column("project", sa.String(length=100), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_encrypted", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_variables")),
        sa.UniqueConstraint("name", "scope", "project", name="uq_variables_name_scope_project"),
    )
    op.create_index(op.f("ix_variables_name"), "variables", ["name"], unique=False)
    op.create_index(op.f("ix_variables_project"), "variables", ["project"], unique=False)
    op.create_index(op.f("ix_variables_scope"), "variables", ["scope"], unique=False)

    op.create_table(
        "workflows",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("definition", json_type(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_workflows")),
    )
    op.create_index(op.f("ix_workflows_is_active"), "workflows", ["is_active"], unique=False)
    op.create_index(op.f("ix_workflows_name"), "workflows", ["name"], unique=True)

    op.create_table(
        "schedules",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("job_id", sa.Integer(), nullable=True),
        sa.Column("workflow_id", sa.Integer(), nullable=True),
        sa.Column("cron_expression", sa.String(length=120), nullable=True),
        sa.Column("interval_seconds", sa.Integer(), nullable=True),
        sa.Column("start_date", sa.DateTime(), nullable=True),
        sa.Column("end_date", sa.DateTime(), nullable=True),
        sa.Column("timezone", sa.String(length=64), nullable=False),
        sa.Column("is_enabled", sa.Boolean(), nullable=False),
        sa.Column("next_run", sa.DateTime(), nullable=True),
        sa.Column("last_run", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint(
            "(cron_expression IS NOT NULL AND interval_seconds IS NULL) "
            "OR (cron_expression IS NULL AND interval_seconds IS NOT NULL)",
            name=op.f("ck_schedules_single_trigger"),
        ),
        sa.CheckConstraint(
            "(job_id IS NOT NULL AND workflow_id IS NULL) OR (job_id IS NULL AND workflow_id IS NOT NULL)",
            name=op.f("ck_schedules_single_target"),
        ),
        sa.ForeignKeyConstraint(
            ["job_id"], ["jobs.id"], name=op.f("fk_schedules_job_id_jobs"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["workflow_id"],
            ["workflows.id"],
            name=op.f("fk_schedules_workflow_id_workflows"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_schedules")),
    )
    op.create_index(op.f("ix_schedules_is_enabled"), "schedules", ["is_enabled"], unique=False)
    op.create_index(op.f("ix_schedules_job_id"), "schedules", ["job_id"], unique=False)
    op.create_index(op.f("ix_schedules_next_run"), "schedules", ["next_run"], unique=False)
    op.create_index(op.f("ix_schedules_workflow_id"), "schedules", ["workflow_id"], unique=False)

    op.create_table(
        "workflow_executions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("workflow_id", sa.Integer(), nullable=False),
        sa.Column("status", enum_type("workflow_execution_status", *EXECUTION_STATUSES), nullable=False),
        sa.Column("triggered_by", sa.String(length=50), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("started_at", sa.DateTime(), nullable=True),
        sa.Column("finished_at", sa.DateTime(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(
            ["workflow_id"],
            ["workflows.id"],
            name=op.f("fk_workflow_executions_workflow_id_workflows"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_workflow_executions")),
    )
    op.create_index(
        op.f("ix_workflow_executions_created_at"), "workflow_executions", ["created_at"], unique=False
    )
    op.create_index(op.f("ix_workflow_executions_status"), "workflow_executions", ["status"], unique=False)
    op.create_index(
        op.f("ix_workflow_executions_workflow_id"), "workflow_executions", ["workflow_id"], unique=False
    )

    op.create_table(
        "executions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("job_id", sa.Integer(), nullable=False),
        sa.Column("workflow_execution_id", sa.Integer(), nullable=True),
        sa.Column("node_id", sa.String(length=100), nullable=True),
        sa.Column("status", enum_type("execution_status", *EXECUTION_STATUSES), nullable=False),
        sa.Column("trigger", enum_type("trigger_type", "manual", "scheduled", "workflow"), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("started_at", sa.DateTime(), nullable=True),
        sa.Column("finished_at", sa.DateTime(), nullable=True),
        sa.Column("duration_seconds", sa.Float(), nullable=True),
        sa.Column("exit_code", sa.Integer(), nullable=True),
        sa.Column("stdout", sa.Text(), nullable=False),
        sa.Column("stderr", sa.Text(), nullable=False),
        sa.Column("retry_count", sa.Integer(), nullable=False),
        sa.Column("retry_of_id", sa.Integer(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(
            ["job_id"], ["jobs.id"], name=op.f("fk_executions_job_id_jobs"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["retry_of_id"],
            ["executions.id"],
            name=op.f("fk_executions_retry_of_id_executions"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["workflow_execution_id"],
            ["workflow_executions.id"],
            name=op.f("fk_executions_workflow_execution_id_workflow_executions"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_executions")),
    )
    op.create_index(op.f("ix_executions_created_at"), "executions", ["created_at"], unique=False)
    op.create_index(op.f("ix_executions_job_id"), "executions", ["job_id"], unique=False)
    op.create_index("ix_executions_job_id_created_at", "executions", ["job_id", "created_at"], unique=False)
    op.create_index(op.f("ix_executions_status"), "executions", ["status"], unique=False)
    op.create_index("ix_executions_status_created_at", "executions", ["status", "created_at"], unique=False)
    op.create_index(
        op.f("ix_executions_workflow_execution_id"), "executions", ["workflow_execution_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_executions_workflow_execution_id"), table_name="executions")
    op.drop_index("ix_executions_status_created_at", table_name="executions")
    op.drop_index(op.f("ix_executions_status"), table_name="executions")
    op.drop_index("ix_executions_job_id_created_at", table_name="executions")
    op.drop_index(op.f("ix_executions_job_id"), table_name="executions")
    op.drop_index(op.f("ix_executions_created_at"), table_name="executions")
    op.drop_table("executions")

    op.drop_index(op.f("ix_workflow_executions_workflow_id"), table_name="workflow_executions")
    op.drop_index(op.f("ix_workflow_executions_status"), table_name="workflow_executions")
    op.drop_index(op.f("ix_workflow_executions_created_at"), table_name="workflow_executions")
    op.drop_table("workflow_executions")

    op.drop_index(op.f("ix_schedules_workflow_id"), table_name="schedules")
    op.drop_index(op.f("ix_schedules_next_run"), table_name="schedules")
    op.drop_index(op.f("ix_schedules_job_id"), table_name="schedules")
    op.drop_index(op.f("ix_schedules_is_enabled"), table_name="schedules")
    op.drop_table("schedules")

    op.drop_index(op.f("ix_workflows_name"), table_name="workflows")
    op.drop_index(op.f("ix_workflows_is_active"), table_name="workflows")
    op.drop_table("workflows")

    op.drop_index(op.f("ix_variables_scope"), table_name="variables")
    op.drop_index(op.f("ix_variables_project"), table_name="variables")
    op.drop_index(op.f("ix_variables_name"), table_name="variables")
    op.drop_table("variables")

    op.drop_index(op.f("ix_jobs_project"), table_name="jobs")
    op.drop_index(op.f("ix_jobs_name"), table_name="jobs")
    op.drop_index(op.f("ix_jobs_job_type"), table_name="jobs")
    op.drop_index(op.f("ix_jobs_is_active"), table_name="jobs")
    op.drop_table("jobs")
