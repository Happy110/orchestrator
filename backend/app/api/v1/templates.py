"""Workflow template endpoints."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.workflow import Workflow
from app.schemas.workflow import WorkflowRead
from app.services import workflow_service
from app.utils.dependencies import get_current_user

router = APIRouter(prefix="/workflow-templates", tags=["workflow-templates"])


@router.get("/", response_model=List[WorkflowRead])
def list_templates(db: Session = Depends(get_db), user=Depends(get_current_user)):
    """List all workflows marked as templates."""
    workflows = db.execute(select(Workflow).where(Workflow.is_template == True)).scalars().all()  # noqa: E712
    return workflow_service.build_workflow_reads(db, list(workflows))


@router.post("/{workflow_id}/save-as-template")
def save_as_template(workflow_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Mark a workflow as a template."""
    wf = db.get(Workflow, workflow_id)
    if not wf:
        raise HTTPException(404, "Workflow not found")
    wf.is_template = True
    db.commit()
    return {"status": "ok", "workflow_id": workflow_id}


@router.post("/{workflow_id}/unmark-template")
def unmark_template(workflow_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Remove template flag from a workflow."""
    wf = db.get(Workflow, workflow_id)
    if not wf:
        raise HTTPException(404, "Workflow not found")
    wf.is_template = False
    db.commit()
    return {"status": "ok", "workflow_id": workflow_id}


@router.post("/{workflow_id}/clone", response_model=WorkflowRead)
def clone_workflow(
    workflow_id: int,
    name: str = Query(..., min_length=1, max_length=255),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """Clone a workflow (or template) into a new workflow."""
    wf = db.get(Workflow, workflow_id)
    if not wf:
        raise HTTPException(404, "Workflow not found")
    clone = Workflow(
        name=name,
        description=f"Cloned from {wf.name}",
        definition=wf.definition,
        is_active=False,
        is_template=False,
    )
    db.add(clone)
    db.commit()
    db.refresh(clone)
    return workflow_service.to_read(db, clone)
