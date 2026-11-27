"""Execution queries, logs, cancellation, retries and retention."""

from datetime import datetime, timedelta
from typing import List, Optional, Sequence, Tuple

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, defer, joinedload

from app.database import SessionLocal
from app.engine.executor import execute_job, executor
from app.exceptions import ConflictError, NotFoundError
from app.models.execution import Execution, ExecutionStatus, TriggerType
from app.models.job import Job
from app.models.workflow import WorkflowExecution
from app.schemas.execution import ExecutionDetail, ExecutionLogs, ExecutionRead
from app.utils.datetime_utils import utcnow
from app.utils.logging import get_logger

logger = get_logger(__name__)


def list_executions(
    db: Session,
    *,
    page: int = 1,
    page_size: int = 20,
    statuses: Optional[Sequence[ExecutionStatus]] = None,
    job_id: Optional[int] = None,
    workflow_execution_id: Optional[int] = None,
    trigger: Optional[TriggerType] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    search: Optional[str] = None,
) -> Tuple[List[Execution], int]:
    conditions = []
    if statuses:
        conditions.append(Execution.status.in_(list(statuses)))
    if job_id is not None:
        conditions.append(Execution.job_id == job_id)
    if workflow_execution_id is not None:
        conditions.append(Execution.workflow_execution_id == workflow_execution_id)
    if trigger is not None:
        conditions.append(Execution.trigger == trigger)
    if date_from is not None:
        conditions.append(Execution.created_at >= date_from)
    if date_to is not None:
        conditions.append(Execution.created_at <= date_to)
    needs_join = bool(search and search.strip())
    if needs_join:
        escaped = search.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        conditions.append(func.lower(Job.name).like(f"%{escaped}%", escape="\\"))

    count_query = select(func.count(Execution.id))
    if needs_join:
        count_query = count_query.join(Job, Job.id == Execution.job_id)
    total = db.scalar(count_query.where(*conditions)) or 0

    query = select(Execution).options(
        joinedload(Execution.job), defer(Execution.stdout), defer(Execution.stderr)
    )
    if needs_join:
        query = query.join(Job, Job.id == Execution.job_id)
    query = (
        query.where(*conditions)
        .order_by(Execution.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return list(db.scalars(query).unique()), int(total)


def get_execution(db: Session, execution_id: int) -> Execution:
    execution = db.get(Execution, execution_id)
    if execution is None:
        raise NotFoundError(f"Execution {execution_id} not found")
    return execution


def to_read(execution: Execution) -> ExecutionRead:
    return ExecutionRead.model_validate(execution)


def to_detail(execution: Execution) -> ExecutionDetail:
    detail = ExecutionDetail.model_validate(execution)
    live = executor.get_live(execution.id)
    if live is not None and not execution.status.is_terminal:
        detail.stdout = live.stdout.getvalue()
        detail.stderr = live.stderr.getvalue()
        detail.is_live = True
    return detail


def get_logs(db: Session, execution_id: int) -> ExecutionLogs:
    execution = get_execution(db, execution_id)
    live = executor.get_live(execution_id)
    if live is not None and not execution.status.is_terminal:
        return ExecutionLogs(
            execution_id=execution_id,
            status=execution.status,
            stdout=live.stdout.getvalue(),
            stderr=live.stderr.getvalue(),
            stdout_offset=live.stdout.total,
            stderr_offset=live.stderr.total,
            is_live=True,
        )
    return ExecutionLogs(
        execution_id=execution_id,
        status=execution.status,
        stdout=execution.stdout or "",
        stderr=execution.stderr or "",
        stdout_offset=len(execution.stdout or ""),
        stderr_offset=len(execution.stderr or ""),
        is_live=False,
    )


async def cancel_execution(db: Session, execution_id: int) -> Execution:
    execution = get_execution(db, execution_id)
    if execution.status.is_terminal:
        raise ConflictError(f"Execution {execution_id} is already {execution.status.value}")
    await executor.cancel(execution_id, "Cancelled by user")
    db.refresh(execution)
    return execution


async def retry_execution(db: Session, execution_id: int) -> Execution:
    execution = get_execution(db, execution_id)
    if not execution.status.is_terminal:
        raise ConflictError(f"Execution {execution_id} is still {execution.status.value}")
    job = execution.job
    if job is None:
        raise NotFoundError("The job of this execution no longer exists")
    if not job.is_active:
        raise ConflictError(f"Job '{job.name}' is inactive; activate it before retrying")
    return await execute_job(job.id, db, TriggerType.MANUAL, retry_of_id=execution.id)


def purge_old_executions(retention_days: int) -> int:
    """Delete finished executions (and workflow runs) older than ``retention_days``."""
    if retention_days <= 0:
        return 0
    cutoff = utcnow() - timedelta(days=retention_days)
    terminal = list(ExecutionStatus.terminal())
    with SessionLocal() as db:
        result = db.execute(
            delete(Execution).where(
                Execution.status.in_(terminal),
                Execution.created_at < cutoff,
                Execution.workflow_execution_id.is_(None),
            )
        )
        workflow_result = db.execute(
            delete(WorkflowExecution).where(
                WorkflowExecution.status.in_(terminal),
                WorkflowExecution.created_at < cutoff,
            )
        )
        db.commit()
    removed = int(result.rowcount or 0) + int(workflow_result.rowcount or 0)
    if removed:
        logger.info("Purged old executions", extra={"removed": removed, "retention_days": retention_days})
    return removed
