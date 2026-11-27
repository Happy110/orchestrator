"""Workflow and workflow execution endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from app.database import get_db
from app.engine.workflow_engine import execute_workflow, workflow_engine
from app.exceptions import ConflictError, ValidationError
from app.schemas.workflow import (
    WorkflowCreate,
    WorkflowExecutionDetail,
    WorkflowExecutionRead,
    WorkflowRead,
    WorkflowUpdate,
)
from app.services import workflow_service

router = APIRouter()


@router.get("/workflows", response_model=List[WorkflowRead], summary="List workflows")
def list_workflows(
    search: Optional[str] = Query(None, max_length=200),
    is_active: Optional[bool] = Query(None),
    db: Session = Depends(get_db),
) -> List[WorkflowRead]:
    workflows = workflow_service.list_workflows(db, search=search, is_active=is_active)
    return workflow_service.build_workflow_reads(db, workflows)


@router.post(
    "/workflows",
    response_model=WorkflowRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a workflow",
)
def create_workflow(payload: WorkflowCreate, db: Session = Depends(get_db)) -> WorkflowRead:
    return workflow_service.to_read(db, workflow_service.create_workflow(db, payload))


@router.get("/workflows/{workflow_id}", response_model=WorkflowRead, summary="Get a workflow")
def get_workflow(workflow_id: int, db: Session = Depends(get_db)) -> WorkflowRead:
    return workflow_service.to_read(db, workflow_service.get_workflow(db, workflow_id))


@router.put("/workflows/{workflow_id}", response_model=WorkflowRead, summary="Update a workflow")
def update_workflow(workflow_id: int, payload: WorkflowUpdate, db: Session = Depends(get_db)) -> WorkflowRead:
    return workflow_service.to_read(db, workflow_service.update_workflow(db, workflow_id, payload))


@router.delete(
    "/workflows/{workflow_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Delete a workflow",
)
async def delete_workflow(
    workflow_id: int,
    force: bool = Query(False, description="Cancel running executions before deleting"),
    db: Session = Depends(get_db),
) -> Response:
    workflow_service.get_workflow(db, workflow_id)
    active = workflow_service.active_workflow_execution_ids(db, workflow_id)
    if active and not force:
        raise ConflictError("Workflow has running executions. Cancel them first or delete with force=true.")
    for workflow_execution_id in active:
        await workflow_engine.cancel(workflow_execution_id, "Cancelled: workflow deleted")
    await run_in_threadpool(workflow_service.delete_workflow, db, workflow_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/workflows/{workflow_id}/run",
    response_model=WorkflowExecutionRead,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Run a workflow now",
)
async def run_workflow(workflow_id: int, db: Session = Depends(get_db)) -> WorkflowExecutionRead:
    workflow = workflow_service.get_workflow(db, workflow_id)
    if not workflow.is_active:
        raise ConflictError(f"Workflow '{workflow.name}' is inactive; activate it before running")
    if not (workflow.definition or {}).get("nodes"):
        raise ValidationError("Workflow has no nodes; add at least one job before running it")
    workflow_execution = await execute_workflow(workflow.id, db, "manual")
    return workflow_service.workflow_execution_to_read(workflow_execution)


@router.get(
    "/workflows/{workflow_id}/executions",
    response_model=List[WorkflowExecutionRead],
    summary="Execution history of a workflow",
)
def list_workflow_executions(
    workflow_id: int,
    limit: int = Query(25, ge=1, le=200),
    db: Session = Depends(get_db),
) -> List[WorkflowExecutionRead]:
    executions = workflow_service.list_workflow_executions(db, workflow_id, limit)
    return [workflow_service.workflow_execution_to_read(item) for item in executions]


@router.get(
    "/workflow-executions/{workflow_execution_id}",
    response_model=WorkflowExecutionDetail,
    summary="Get a workflow execution with its node executions",
)
def get_workflow_execution(workflow_execution_id: int, db: Session = Depends(get_db)) -> WorkflowExecutionDetail:
    workflow_execution = workflow_service.get_workflow_execution(db, workflow_execution_id)
    return workflow_service.workflow_execution_detail(db, workflow_execution)


@router.post(
    "/workflow-executions/{workflow_execution_id}/cancel",
    response_model=WorkflowExecutionRead,
    summary="Cancel a running workflow execution",
)
async def cancel_workflow_execution(
    workflow_execution_id: int, db: Session = Depends(get_db)
) -> WorkflowExecutionRead:
    workflow_execution = workflow_service.get_workflow_execution(db, workflow_execution_id)
    if workflow_execution.status.is_terminal:
        raise ConflictError(
            f"Workflow execution {workflow_execution_id} is already {workflow_execution.status.value}"
        )
    await workflow_engine.cancel(workflow_execution_id, "Cancelled by user")
    db.refresh(workflow_execution)
    return workflow_service.workflow_execution_to_read(workflow_execution)
