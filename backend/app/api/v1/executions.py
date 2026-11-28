"""Execution endpoints."""

from datetime import datetime, timedelta
from typing import Dict, List, Optional

from fastapi import APIRouter, Body, Depends, Query, Response, status
from sqlalchemy import delete as sa_delete
from sqlalchemy.orm import Session

from app.database import get_db
from app.exceptions import ValidationError
from app.models.execution import ExecutionStatus, TriggerType
from app.schemas.common import Page, page_count
from app.schemas.execution import ExecutionDetail, ExecutionLogs, ExecutionRead
from app.services import execution_service
from app.utils.datetime_utils import to_naive_utc

router = APIRouter()


def _parse_statuses(value: Optional[str]) -> Optional[List[ExecutionStatus]]:
    if not value:
        return None
    statuses = []
    for item in value.split(","):
        item = item.strip().lower()
        if not item:
            continue
        try:
            statuses.append(ExecutionStatus(item))
        except ValueError as exc:
            allowed = ", ".join(member.value for member in ExecutionStatus)
            raise ValidationError(f"Invalid status '{item}'. Allowed: {allowed}") from exc
    return statuses or None


@router.get("", response_model=Page[ExecutionRead], summary="List executions")
def list_executions(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=500),
    status_filter: Optional[str] = Query(
        None, alias="status", description="Comma separated statuses, e.g. failed,cancelled"
    ),
    job_id: Optional[int] = Query(None),
    workflow_execution_id: Optional[int] = Query(None),
    trigger: Optional[TriggerType] = Query(None),
    date_from: Optional[datetime] = Query(None, description="ISO-8601, inclusive"),
    date_to: Optional[datetime] = Query(None, description="ISO-8601, inclusive"),
    search: Optional[str] = Query(None, max_length=200, description="Filter by job name"),
    db: Session = Depends(get_db),
) -> Page[ExecutionRead]:
    executions, total = execution_service.list_executions(
        db,
        page=page,
        page_size=page_size,
        statuses=_parse_statuses(status_filter),
        job_id=job_id,
        workflow_execution_id=workflow_execution_id,
        trigger=trigger,
        date_from=to_naive_utc(date_from),
        date_to=to_naive_utc(date_to),
        search=search,
    )
    return Page[ExecutionRead](
        items=[execution_service.to_read(execution) for execution in executions],
        total=total,
        page=page,
        page_size=page_size,
        pages=page_count(total, page_size),
    )


@router.get("/{execution_id}", response_model=ExecutionDetail, summary="Get an execution including output")
def get_execution(execution_id: int, db: Session = Depends(get_db)) -> ExecutionDetail:
    return execution_service.to_detail(execution_service.get_execution(db, execution_id))


@router.post("/{execution_id}/cancel", response_model=ExecutionRead, summary="Cancel a pending or running execution")
async def cancel_execution(execution_id: int, db: Session = Depends(get_db)) -> ExecutionRead:
    execution = await execution_service.cancel_execution(db, execution_id)
    return execution_service.to_read(execution)


@router.post(
    "/{execution_id}/retry",
    response_model=ExecutionRead,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Run the execution's job again",
)
async def retry_execution(execution_id: int, db: Session = Depends(get_db)) -> ExecutionRead:
    execution = await execution_service.retry_execution(db, execution_id)
    return execution_service.to_read(execution)


@router.get("/{execution_id}/logs", response_model=ExecutionLogs, summary="Get stdout/stderr (live while running)")
def get_execution_logs(execution_id: int, db: Session = Depends(get_db)) -> ExecutionLogs:
    return execution_service.get_logs(db, execution_id)


@router.delete(
    "/purge",
    status_code=status.HTTP_200_OK,
    summary="Purge old terminal executions",
)
def purge_executions(
    older_than_days: int = Query(30, ge=1, description="Delete terminal executions older than this many days"),
    db: Session = Depends(get_db),
) -> Dict[str, int]:
    from app.models.execution import Execution
    from app.utils.datetime_utils import utcnow
    cutoff = utcnow() - timedelta(days=older_than_days)
    terminal = [ExecutionStatus.SUCCESS, ExecutionStatus.FAILED, ExecutionStatus.CANCELLED]
    result = db.execute(
        sa_delete(Execution).where(
            Execution.status.in_(terminal),
            Execution.finished_at <= cutoff,
        )
    )
    db.commit()
    return {"deleted": result.rowcount}


@router.delete(
    "",
    status_code=status.HTTP_200_OK,
    summary="Bulk delete executions",
)
def bulk_delete_executions(
    ids: List[int] = Body(..., description="List of execution IDs to delete"),
    db: Session = Depends(get_db),
) -> Dict[str, int]:
    from app.models.execution import Execution
    count = 0
    for eid in ids:
        obj = db.get(Execution, eid)
        if obj and obj.status.is_terminal:
            db.delete(obj)
            count += 1
    db.commit()
    return {"deleted": count}
