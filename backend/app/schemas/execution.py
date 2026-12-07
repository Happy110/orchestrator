"""Execution schemas."""

from typing import Optional

from pydantic import BaseModel

from app.models.execution import ExecutionStatus, TriggerType
from app.models.job import JobType
from app.schemas.common import ORMModel, UTCDateTime


class ExecutionBrief(ORMModel):
    """Compact execution summary embedded in other resources."""

    id: int
    status: ExecutionStatus
    trigger: TriggerType
    created_at: UTCDateTime
    started_at: Optional[UTCDateTime] = None
    finished_at: Optional[UTCDateTime] = None
    duration_seconds: Optional[float] = None
    exit_code: Optional[int] = None


class ExecutionRead(ORMModel):
    id: int
    job_id: Optional[int] = None
    job_name: Optional[str] = None
    job_type: Optional[JobType] = None
    workflow_execution_id: Optional[int] = None
    node_id: Optional[str] = None
    status: ExecutionStatus
    trigger: TriggerType
    created_at: UTCDateTime
    started_at: Optional[UTCDateTime] = None
    finished_at: Optional[UTCDateTime] = None
    duration_seconds: Optional[float] = None
    exit_code: Optional[int] = None
    retry_count: int = 0
    retry_of_id: Optional[int] = None
    error_message: Optional[str] = None


class ExecutionDetail(ExecutionRead):
    stdout: str = ""
    stderr: str = ""
    is_live: bool = False


class ExecutionLogs(BaseModel):
    execution_id: int
    status: ExecutionStatus
    stdout: str
    stderr: str
    # Total number of characters emitted so far per stream. Live log events
    # carry an ``offset`` so clients can merge them without gaps/duplicates.
    stdout_offset: int
    stderr_offset: int
    is_live: bool
