"""Workflow CRUD, validation and workflow execution queries."""

from typing import Any, Dict, List, Optional, Sequence

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, defer, joinedload

from app.api.v1.sse import event_manager
from app.engine.scheduler import scheduler
from app.exceptions import ConflictError, NotFoundError, ValidationError
from app.models.execution import Execution, ExecutionStatus
from app.models.job import Job
from app.models.schedule import Schedule
from app.models.workflow import Workflow, WorkflowExecution
from app.schemas.execution import ExecutionRead
from app.schemas.workflow import (
    WorkflowCreate,
    WorkflowDefinition,
    WorkflowExecutionBrief,
    WorkflowExecutionDetail,
    WorkflowExecutionRead,
    WorkflowRead,
    WorkflowUpdate,
)
from app.utils.logging import get_logger

logger = get_logger(__name__)


def _event_payload(workflow: Workflow) -> Dict[str, Any]:
    return {"id": workflow.id, "name": workflow.name, "is_active": workflow.is_active}


def _validate_jobs(db: Session, definition: WorkflowDefinition) -> None:
    job_ids = {node.job_id for node in definition.nodes if node.job_id is not None}
    if not job_ids:
        return
    existing = set(db.scalars(select(Job.id).where(Job.id.in_(job_ids))))
    missing = sorted(job_ids - existing)
    if missing:
        raise ValidationError(f"Workflow references unknown job id(s): {', '.join(map(str, missing))}")


def _ensure_unique_name(db: Session, name: str, exclude_id: Optional[int] = None) -> None:
    query = select(Workflow.id).where(func.lower(Workflow.name) == name.lower())
    if exclude_id is not None:
        query = query.where(Workflow.id != exclude_id)
    if db.scalar(query) is not None:
        raise ConflictError(f"A workflow named '{name}' already exists")


def list_workflows(
    db: Session, *, search: Optional[str] = None, is_active: Optional[bool] = None
) -> List[Workflow]:
    query = select(Workflow)
    if search and search.strip():
        escaped = search.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = f"%{escaped}%"
        query = query.where(
            or_(
                func.lower(Workflow.name).like(pattern, escape="\\"),
                func.lower(func.coalesce(Workflow.description, "")).like(pattern, escape="\\"),
            )
        )
    if is_active is not None:
        query = query.where(Workflow.is_active.is_(is_active))
    return list(db.scalars(query.order_by(Workflow.name)))


def get_workflow(db: Session, workflow_id: int) -> Workflow:
    workflow = db.get(Workflow, workflow_id)
    if workflow is None:
        raise NotFoundError(f"Workflow {workflow_id} not found")
    return workflow


def build_workflow_reads(db: Session, workflows: Sequence[Workflow]) -> List[WorkflowRead]:
    if not workflows:
        return []
    ids = [workflow.id for workflow in workflows]
    latest_ids = (
        select(func.max(WorkflowExecution.id))
        .where(WorkflowExecution.workflow_id.in_(ids))
        .group_by(WorkflowExecution.workflow_id)
    )
    latest = {
        item.workflow_id: item
        for item in db.scalars(select(WorkflowExecution).where(WorkflowExecution.id.in_(latest_ids)))
    }
    counts = {
        workflow_id: count
        for workflow_id, count in db.execute(
            select(Schedule.workflow_id, func.count(Schedule.id))
            .where(Schedule.workflow_id.in_(ids))
            .group_by(Schedule.workflow_id)
        ).all()
    }
    reads = []
    for workflow in workflows:
        read = WorkflowRead.model_validate(workflow)
        read.node_count = len(read.definition.nodes)
        read.schedule_count = int(counts.get(workflow.id, 0))
        last = latest.get(workflow.id)
        read.last_execution = WorkflowExecutionBrief.model_validate(last) if last is not None else None
        reads.append(read)
    return reads


def to_read(db: Session, workflow: Workflow) -> WorkflowRead:
    return build_workflow_reads(db, [workflow])[0]


def create_workflow(db: Session, data: WorkflowCreate) -> Workflow:
    _ensure_unique_name(db, data.name)
    _validate_jobs(db, data.definition)
    workflow = Workflow(
        name=data.name,
        description=data.description,
        is_active=data.is_active,
        definition=data.definition.model_dump(mode="json"),
    )
    db.add(workflow)
    db.commit()
    db.refresh(workflow)
    event_manager.broadcast("workflow.created", _event_payload(workflow))
    logger.info("Workflow created", extra={"workflow_id": workflow.id})
    return workflow


def update_workflow(db: Session, workflow_id: int, data: WorkflowUpdate) -> Workflow:
    workflow = get_workflow(db, workflow_id)
    updates = data.model_dump(exclude_unset=True)
    if updates.get("name") and updates["name"].lower() != workflow.name.lower():
        _ensure_unique_name(db, updates["name"], exclude_id=workflow.id)
        workflow.name = updates["name"]
    if "description" in updates:
        workflow.description = updates["description"]
    if updates.get("is_active") is not None:
        workflow.is_active = bool(updates["is_active"])
    if data.definition is not None:
        _validate_jobs(db, data.definition)
        workflow.definition = data.definition.model_dump(mode="json")
    db.commit()
    db.refresh(workflow)
    event_manager.broadcast("workflow.updated", _event_payload(workflow))
    return workflow


def active_workflow_execution_ids(db: Session, workflow_id: int) -> List[int]:
    return list(
        db.scalars(
            select(WorkflowExecution.id).where(
                WorkflowExecution.workflow_id == workflow_id,
                WorkflowExecution.status.in_([ExecutionStatus.PENDING, ExecutionStatus.RUNNING]),
            )
        )
    )


def delete_workflow(db: Session, workflow_id: int) -> None:
    """Delete a workflow, its schedules and run history (callers cancel active runs first)."""
    workflow = get_workflow(db, workflow_id)
    for schedule in list(workflow.schedules):
        scheduler.remove_job(schedule.id)
    payload = _event_payload(workflow)
    db.delete(workflow)
    db.commit()
    event_manager.broadcast("workflow.deleted", payload)
    logger.info("Workflow deleted", extra={"workflow_id": workflow_id})


# ---------------------------------------------------------- workflow executions
def list_workflow_executions(db: Session, workflow_id: int, limit: int = 25) -> List[WorkflowExecution]:
    get_workflow(db, workflow_id)
    query = (
        select(WorkflowExecution)
        .options(joinedload(WorkflowExecution.workflow))
        .where(WorkflowExecution.workflow_id == workflow_id)
        .order_by(WorkflowExecution.id.desc())
        .limit(limit)
    )
    return list(db.scalars(query))


def get_workflow_execution(db: Session, workflow_execution_id: int) -> WorkflowExecution:
    workflow_execution = db.get(WorkflowExecution, workflow_execution_id)
    if workflow_execution is None:
        raise NotFoundError(f"Workflow execution {workflow_execution_id} not found")
    return workflow_execution


def workflow_execution_to_read(workflow_execution: WorkflowExecution) -> WorkflowExecutionRead:
    return WorkflowExecutionRead.model_validate(workflow_execution)


def workflow_execution_detail(db: Session, workflow_execution: WorkflowExecution) -> WorkflowExecutionDetail:
    executions = db.scalars(
        select(Execution)
        .options(joinedload(Execution.job), defer(Execution.stdout), defer(Execution.stderr))
        .where(Execution.workflow_execution_id == workflow_execution.id)
        .order_by(Execution.id)
    ).all()
    detail = WorkflowExecutionDetail.model_validate(workflow_execution)
    detail.node_executions = [ExecutionRead.model_validate(execution) for execution in executions]
    return detail
