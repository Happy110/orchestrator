"""Workflow (DAG of jobs) and WorkflowExecution models."""

from datetime import datetime
from typing import TYPE_CHECKING, Any, Dict, List, Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.execution import ExecutionStatus
from app.models.mixins import JSONType, TimestampMixin, enum_type
from app.utils.datetime_utils import utcnow

if TYPE_CHECKING:  # pragma: no cover
    from app.models.execution import Execution
    from app.models.schedule import Schedule


def empty_definition() -> Dict[str, Any]:
    return {"nodes": [], "edges": []}


class Workflow(TimestampMixin, Base):
    __tablename__ = "workflows"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False, unique=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    # {"nodes": [{"id", "job_id", "label", "position": {"x", "y"}}], "edges": [{"id", "source", "target"}]}
    definition: Mapped[Dict[str, Any]] = mapped_column(JSONType, nullable=False, default=empty_definition)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    is_template: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")

    executions: Mapped[List["WorkflowExecution"]] = relationship(
        back_populates="workflow", cascade="all, delete-orphan", passive_deletes=True
    )
    schedules: Mapped[List["Schedule"]] = relationship(
        back_populates="workflow", cascade="all, delete-orphan", passive_deletes=True
    )

    @property
    def node_count(self) -> int:
        return len((self.definition or {}).get("nodes", []))

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Workflow id={self.id} name={self.name!r}>"


class WorkflowExecution(Base):
    __tablename__ = "workflow_executions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workflow_id: Mapped[int] = mapped_column(
        ForeignKey("workflows.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[ExecutionStatus] = mapped_column(
        enum_type(ExecutionStatus, "workflow_execution_status"),
        nullable=False,
        default=ExecutionStatus.PENDING,
        index=True,
    )
    triggered_by: Mapped[str] = mapped_column(String(50), nullable=False, default="manual")
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow, index=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    # Per-node results for control-flow nodes (if/switch/fail/foreach/etc.)
    # {"node_id": {"status","branch","variables_set","expression","duration_ms","error"}}
    node_results: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSONType, nullable=True)
    dry_run: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")

    workflow: Mapped["Workflow"] = relationship(back_populates="executions")
    executions: Mapped[List["Execution"]] = relationship(
        back_populates="workflow_execution", cascade="all, delete-orphan", passive_deletes=True
    )

    @property
    def workflow_name(self) -> Optional[str]:
        return self.workflow.name if self.workflow is not None else None

    @property
    def duration_seconds(self) -> Optional[float]:
        if self.started_at is None or self.finished_at is None:
            return None
        return round((self.finished_at - self.started_at).total_seconds(), 3)

    def __repr__(self) -> str:  # pragma: no cover
        return f"<WorkflowExecution id={self.id} workflow_id={self.workflow_id} status={self.status}>"
