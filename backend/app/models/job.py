"""Job model - a unit of work that can be executed manually, on a schedule or in a workflow."""

import enum
from typing import TYPE_CHECKING, Any, Dict, List, Optional

from sqlalchemy import Boolean, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.mixins import JSONType, TimestampMixin, enum_type

if TYPE_CHECKING:  # pragma: no cover
    from app.models.execution import Execution
    from app.models.schedule import Schedule


class JobType(str, enum.Enum):
    SHELL = "shell"
    PYTHON = "python"
    COMMAND = "command"
    POWERSHELL = "powershell"
    BATCH = "batch"


class Job(TimestampMixin, Base):
    __tablename__ = "jobs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False, unique=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    job_type: Mapped[JobType] = mapped_column(enum_type(JobType, "job_type"), nullable=False, index=True)
    # Inline command / script body. Mutually exclusive with script_path.
    command: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    # Path to a script file, optionally followed by arguments.
    script_path: Mapped[Optional[str]] = mapped_column(String(1024), nullable=True)
    working_dir: Mapped[Optional[str]] = mapped_column(String(1024), nullable=True)
    env_vars: Mapped[Dict[str, Any]] = mapped_column(JSONType, nullable=False, default=dict)
    # Optional project used to resolve project-scoped variables.
    project: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    # Seconds; NULL falls back to settings.EXECUTION_TIMEOUT.
    timeout: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    max_retries: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # Seconds to wait between automatic retries.
    retry_delay: Mapped[int] = mapped_column(Integer, nullable=False, default=60)

    schedules: Mapped[List["Schedule"]] = relationship(
        back_populates="job", cascade="all, delete-orphan", passive_deletes=True
    )
    executions: Mapped[List["Execution"]] = relationship(
        back_populates="job", cascade="all, delete-orphan", passive_deletes=True
    )

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Job id={self.id} name={self.name!r} type={self.job_type}>"
