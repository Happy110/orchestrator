"""Dashboard and system information schemas."""

from typing import List, Optional

from pydantic import BaseModel

from app.schemas.common import UTCDateTime
from app.schemas.execution import ExecutionRead


class DailyExecutionStats(BaseModel):
    date: str
    total: int
    success: int
    failed: int
    cancelled: int


class UpcomingRun(BaseModel):
    schedule_id: int
    target_type: str
    target_id: int
    target_name: Optional[str] = None
    next_run: UTCDateTime
    cron_expression: Optional[str] = None
    interval_seconds: Optional[int] = None


class DashboardStats(BaseModel):
    total_jobs: int
    active_jobs: int
    total_workflows: int
    total_schedules: int
    active_schedules: int
    running_executions: int
    pending_executions: int
    executions_today: int
    succeeded_today: int
    failed_today: int
    # Percentage of successful finished executions over the last 7 days.
    success_rate: Optional[float] = None
    avg_duration_seconds: Optional[float] = None
    executions_by_day: List[DailyExecutionStats]
    recent_executions: List[ExecutionRead]
    upcoming_runs: List[UpcomingRun]


class RunnerInfo(BaseModel):
    job_type: str
    available: bool
    executable: Optional[str] = None
    note: Optional[str] = None


class SystemInfo(BaseModel):
    name: str
    version: str
    platform: str
    python_version: str
    database: str
    scheduler_enabled: bool
    scheduler_running: bool
    scheduled_jobs: int
    max_workers: int
    running_executions: int
    execution_timeout: int
    runners: List[RunnerInfo]
