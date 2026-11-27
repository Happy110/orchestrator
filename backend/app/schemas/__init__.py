"""Pydantic request/response schemas."""

from app.schemas.common import MessageResponse, Page, UTCDateTime
from app.schemas.dashboard import DailyExecutionStats, DashboardStats, RunnerInfo, SystemInfo, UpcomingRun
from app.schemas.execution import ExecutionBrief, ExecutionDetail, ExecutionLogs, ExecutionRead
from app.schemas.job import JobCloneRequest, JobCreate, JobRead, JobUpdate
from app.schemas.schedule import (
    ScheduleCreate,
    SchedulePreviewRequest,
    SchedulePreviewResponse,
    ScheduleRead,
    ScheduleUpdate,
)
from app.schemas.variable import VariableCreate, VariableRead, VariableUpdate
from app.schemas.workflow import (
    WorkflowCreate,
    WorkflowDefinition,
    WorkflowEdge,
    WorkflowExecutionBrief,
    WorkflowExecutionDetail,
    WorkflowExecutionRead,
    WorkflowNode,
    WorkflowRead,
    WorkflowUpdate,
)

__all__ = [
    "DailyExecutionStats",
    "DashboardStats",
    "ExecutionBrief",
    "ExecutionDetail",
    "ExecutionLogs",
    "ExecutionRead",
    "JobCloneRequest",
    "JobCreate",
    "JobRead",
    "JobUpdate",
    "MessageResponse",
    "Page",
    "RunnerInfo",
    "ScheduleCreate",
    "SchedulePreviewRequest",
    "SchedulePreviewResponse",
    "ScheduleRead",
    "ScheduleUpdate",
    "SystemInfo",
    "UTCDateTime",
    "UpcomingRun",
    "VariableCreate",
    "VariableRead",
    "VariableUpdate",
    "WorkflowCreate",
    "WorkflowDefinition",
    "WorkflowEdge",
    "WorkflowExecutionBrief",
    "WorkflowExecutionDetail",
    "WorkflowExecutionRead",
    "WorkflowNode",
    "WorkflowRead",
    "WorkflowUpdate",
]
