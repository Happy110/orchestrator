"""Job endpoints."""

from typing import Dict, List, Optional

from fastapi import APIRouter, Body, Depends, Query, Response, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from app.database import get_db
from app.engine.executor import execute_job, executor
from app.exceptions import ConflictError
from app.models.execution import TriggerType
from app.models.job import JobType
from app.schemas.common import Page, page_count
from app.schemas.execution import ExecutionRead
from app.schemas.job import JobCloneRequest, JobCreate, JobRead, JobUpdate
from app.services import execution_service, job_service

router = APIRouter()


@router.get("", response_model=Page[JobRead], summary="List jobs")
def list_jobs(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    search: Optional[str] = Query(None, max_length=200),
    job_type: Optional[JobType] = Query(None),
    is_active: Optional[bool] = Query(None),
    project: Optional[str] = Query(None, max_length=100),
    sort: str = Query("name", pattern=r"^-?(name|created_at|updated_at|job_type)$"),
    db: Session = Depends(get_db),
) -> Page[JobRead]:
    jobs, total = job_service.list_jobs(
        db,
        page=page,
        page_size=page_size,
        search=search,
        job_type=job_type,
        is_active=is_active,
        project=project,
        sort=sort,
    )
    return Page[JobRead](
        items=job_service.build_job_reads(db, jobs),
        total=total,
        page=page,
        page_size=page_size,
        pages=page_count(total, page_size),
    )


@router.get("/projects", response_model=List[str], summary="List distinct job projects")
def list_projects(db: Session = Depends(get_db)) -> List[str]:
    return job_service.list_projects(db)


@router.post("", response_model=JobRead, status_code=status.HTTP_201_CREATED, summary="Create a job")
def create_job(payload: JobCreate, db: Session = Depends(get_db)) -> JobRead:
    job = job_service.create_job(db, payload)
    return job_service.to_read(db, job)


@router.get("/{job_id}", response_model=JobRead, summary="Get a job")
def get_job(job_id: int, db: Session = Depends(get_db)) -> JobRead:
    return job_service.to_read(db, job_service.get_job(db, job_id))


@router.put("/{job_id}", response_model=JobRead, summary="Update a job")
def update_job(job_id: int, payload: JobUpdate, db: Session = Depends(get_db)) -> JobRead:
    job = job_service.update_job(db, job_id, payload)
    return job_service.to_read(db, job)


@router.delete(
    "/{job_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Delete a job",
)
async def delete_job(
    job_id: int,
    force: bool = Query(False, description="Cancel active runs and remove the job from workflows"),
    db: Session = Depends(get_db),
) -> Response:
    job_service.get_job(db, job_id)
    if force:
        for execution_id in job_service.active_execution_ids(db, job_id):
            await executor.cancel(execution_id, "Cancelled: job deleted")
    await run_in_threadpool(job_service.delete_job, db, job_id, force=force)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{job_id}/run",
    response_model=ExecutionRead,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Run a job now",
)
async def run_job(job_id: int, db: Session = Depends(get_db)) -> ExecutionRead:
    job = job_service.get_job(db, job_id)
    if not job.is_active:
        raise ConflictError(f"Job '{job.name}' is inactive; activate it before running")
    execution = await execute_job(job.id, db, TriggerType.MANUAL)
    return execution_service.to_read(execution)


@router.post(
    "/{job_id}/clone",
    response_model=JobRead,
    status_code=status.HTTP_201_CREATED,
    summary="Clone a job",
)
def clone_job(
    job_id: int,
    payload: Optional[JobCloneRequest] = Body(None),
    db: Session = Depends(get_db),
) -> JobRead:
    clone = job_service.clone_job(db, job_id, payload.name if payload else None)
    return job_service.to_read(db, clone)


@router.delete(
    "",
    status_code=status.HTTP_200_OK,
    summary="Bulk delete jobs",
)
async def bulk_delete_jobs(
    ids: List[int] = Body(..., description="List of job IDs to delete"),
    force: bool = Query(False),
    db: Session = Depends(get_db),
) -> Dict[str, int]:
    count = 0
    from app.models.job import Job as _Job
    for job_id in ids:
        job = db.get(_Job, job_id)
        if job:
            if force:
                for eid in job_service.active_execution_ids(db, job_id):
                    await executor.cancel(eid, "Cancelled: job deleted")
            job_service.delete_job(db, job_id, force=force)
            count += 1
    return {"deleted": count}
