"""Execution model - one run of a job (including automatic retries)."""

import enum
from datetime import datetime
from typing import TYPE_CHECKING, FrozenSet, Optional

from sqlalchemy import DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.job import JobType
from app.models.mixins import enum_type
from app.utils.datetime_utils import utcnow

if TYPE_CHECKING:  # pragma: no cover
    from app.models.job import Job
    from app.models.workflow import WorkflowExecution


class ExecutionStatus(str, enum.Enum):
    PENDING = "pending"
    RUNNING = "running"
    SUCCESS = "success"
    FAILED = "failed"
    CANCELLED = "cancelled"

    @classmethod
    def terminal(cls) -> FrozenSet["ExecutionStatus"]:
        return frozenset({cls.SUCCESS, cls.FAILED, cls.CANCELLED})

    @classmethod
    def active(cls) -> FrozenSet["ExecutionStatus"]:
        return frozenset({cls.PENDING, cls.RUNNING})

    @property
    def is_terminal(self) -> bool:
        return self in ExecutionStatus.terminal()


class TriggerType(str, enum.Enum):
    MANUAL = "manual"
    SCHEDULED = "scheduled"
    WORKFLOW = "workflow"


class Execution(Base):
    __tablename__ = "executions"
    __table_args__ = (
        Index("ix_executions_job_id_created_at", "job_id", "created_at"),
        Index("ix_executions_status_created_at", "status", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    job_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True, index=True
    )
    # Stored at execution-creation time so we can display it after the job is deleted
    job_name_snapshot: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    workflow_execution_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("workflow_executions.id", ondelete="CASCADE"), nullable=True, index=True
    )
    # Id of the workflow node this execution belongs to (workflow runs only).
    node_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    status: Mapped[ExecutionStatus] = mapped_column(
        enum_type(ExecutionStatus, "execution_status"),
        nullable=False,
        default=ExecutionStatus.PENDING,
        index=True,
    )
    trigger: Mapped[TriggerType] = mapped_column(
        enum_type(TriggerType, "trigger_type"), nullable=False, default=TriggerType.MANUAL
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow, index=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    duration_seconds: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    exit_code: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    stdout: Mapped[str] = mapped_column(Text, nullable=False, default="")
    stderr: Mapped[str] = mapped_column(Text, nullable=False, default="")
    retry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # When this execution was started via "retry", the execution it retried.
    retry_of_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("executions.id", ondelete="SET NULL"), nullable=True
    )
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    job: Mapped["Job"] = relationship(back_populates="executions")
    workflow_execution: Mapped[Optional["WorkflowExecution"]] = relationship(
        back_populates="executions"
    )

    @property
    def job_name(self) -> Optional[str]:
        if self.job is not None:
            return self.job.name
        return self.job_name_snapshot  # preserved after job deletion

    @property
    def job_type(self) -> Optional[JobType]:
        return self.job.job_type if self.job is not None else None

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Execution id={self.id} job_id={self.job_id} status={self.status}>"
