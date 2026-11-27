"""Schedule model - cron or interval trigger attached to a job or a workflow."""

from datetime import datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.mixins import TimestampMixin

if TYPE_CHECKING:  # pragma: no cover
    from app.models.job import Job
    from app.models.workflow import Workflow


class Schedule(TimestampMixin, Base):
    __tablename__ = "schedules"
    __table_args__ = (
        CheckConstraint(
            "(job_id IS NOT NULL AND workflow_id IS NULL) OR (job_id IS NULL AND workflow_id IS NOT NULL)",
            name="single_target",
        ),
        CheckConstraint(
            "(cron_expression IS NOT NULL AND interval_seconds IS NULL) "
            "OR (cron_expression IS NULL AND interval_seconds IS NOT NULL)",
            name="single_trigger",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    job_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("jobs.id", ondelete="CASCADE"), nullable=True, index=True
    )
    workflow_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("workflows.id", ondelete="CASCADE"), nullable=True, index=True
    )
    cron_expression: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    interval_seconds: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    start_date: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    end_date: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    timezone: Mapped[str] = mapped_column(String(64), nullable=False, default="UTC")
    is_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    next_run: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True, index=True)
    last_run: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    job: Mapped[Optional["Job"]] = relationship(back_populates="schedules")
    workflow: Mapped[Optional["Workflow"]] = relationship(back_populates="schedules")

    @property
    def target_type(self) -> str:
        return "workflow" if self.workflow_id is not None else "job"

    @property
    def target_name(self) -> Optional[str]:
        if self.workflow_id is not None:
            return self.workflow.name if self.workflow is not None else None
        return self.job.name if self.job is not None else None

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Schedule id={self.id} job_id={self.job_id} workflow_id={self.workflow_id}>"
