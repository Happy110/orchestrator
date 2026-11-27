"""Job CRUD, cloning and read-model enrichment."""

from typing import Any, Dict, List, Optional, Sequence, Tuple

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, defer

from app.api.v1.sse import event_manager
from app.engine.runners.python_runner import remove_job_venv
from app.engine.scheduler import scheduler
from app.exceptions import ConflictError, NotFoundError, ValidationError
from app.models.execution import Execution, ExecutionStatus
from app.models.job import Job, JobType
from app.models.schedule import Schedule
from app.models.workflow import Workflow
from app.schemas.execution import ExecutionBrief
from app.schemas.job import JobCreate, JobRead, JobUpdate, validate_job_target
from app.utils.logging import get_logger

logger = get_logger(__name__)

SORT_FIELDS = {
    "name": Job.name,
    "created_at": Job.created_at,
    "updated_at": Job.updated_at,
    "job_type": Job.job_type,
}
NON_NULLABLE_FIELDS = {"name", "job_type", "env_vars", "is_active", "max_retries", "retry_delay"}


def _like_pattern(term: str) -> str:
    escaped = term.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def _event_payload(job: Job) -> Dict[str, Any]:
    return {"id": job.id, "name": job.name, "job_type": job.job_type.value, "is_active": job.is_active}


def list_jobs(
    db: Session,
    *,
    page: int = 1,
    page_size: int = 20,
    search: Optional[str] = None,
    job_type: Optional[JobType] = None,
    is_active: Optional[bool] = None,
    project: Optional[str] = None,
    sort: str = "name",
) -> Tuple[List[Job], int]:
    query = select(Job)
    if search and search.strip():
        pattern = _like_pattern(search)
        query = query.where(
            or_(
                func.lower(Job.name).like(pattern, escape="\\"),
                func.lower(func.coalesce(Job.description, "")).like(pattern, escape="\\"),
                func.lower(func.coalesce(Job.project, "")).like(pattern, escape="\\"),
            )
        )
    if job_type is not None:
        query = query.where(Job.job_type == job_type)
    if is_active is not None:
        query = query.where(Job.is_active.is_(is_active))
    if project:
        query = query.where(Job.project == project)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0

    descending = sort.startswith("-")
    column = SORT_FIELDS.get(sort.lstrip("-"), Job.name)
    query = query.order_by(column.desc() if descending else column.asc(), Job.id.asc())
    query = query.offset((page - 1) * page_size).limit(page_size)
    return list(db.scalars(query)), int(total)


def list_projects(db: Session) -> List[str]:
    rows = db.scalars(select(Job.project).where(Job.project.is_not(None)).distinct().order_by(Job.project))
    return [row for row in rows if row]


def get_job(db: Session, job_id: int) -> Job:
    job = db.get(Job, job_id)
    if job is None:
        raise NotFoundError(f"Job {job_id} not found")
    return job


def build_job_reads(db: Session, jobs: Sequence[Job]) -> List[JobRead]:
    """Convert jobs to read models with last execution, next run and schedule count."""
    if not jobs:
        return []
    ids = [job.id for job in jobs]
    latest_ids = (
        select(func.max(Execution.id)).where(Execution.job_id.in_(ids)).group_by(Execution.job_id)
    )
    latest = {
        execution.job_id: execution
        for execution in db.scalars(
            select(Execution)
            .where(Execution.id.in_(latest_ids))
            .options(defer(Execution.stdout), defer(Execution.stderr))
        )
    }
    next_runs = {
        job_id: next_run
        for job_id, next_run in db.execute(
            select(Schedule.job_id, func.min(Schedule.next_run))
            .where(Schedule.job_id.in_(ids), Schedule.is_enabled.is_(True))
            .group_by(Schedule.job_id)
        ).all()
    }
    counts = {
        job_id: count
        for job_id, count in db.execute(
            select(Schedule.job_id, func.count(Schedule.id))
            .where(Schedule.job_id.in_(ids))
            .group_by(Schedule.job_id)
        ).all()
    }
    reads: List[JobRead] = []
    for job in jobs:
        read = JobRead.model_validate(job)
        last = latest.get(job.id)
        read.last_execution = ExecutionBrief.model_validate(last) if last is not None else None
        read.next_run = next_runs.get(job.id)
        read.schedule_count = int(counts.get(job.id, 0))
        reads.append(read)
    return reads


def to_read(db: Session, job: Job) -> JobRead:
    return build_job_reads(db, [job])[0]


def _ensure_unique_name(db: Session, name: str, exclude_id: Optional[int] = None) -> None:
    query = select(Job.id).where(func.lower(Job.name) == name.lower())
    if exclude_id is not None:
        query = query.where(Job.id != exclude_id)
    if db.scalar(query) is not None:
        raise ConflictError(f"A job named '{name}' already exists")


def create_job(db: Session, data: JobCreate) -> Job:
    _ensure_unique_name(db, data.name)
    job = Job(**data.model_dump())
    db.add(job)
    db.commit()
    db.refresh(job)
    event_manager.broadcast("job.created", _event_payload(job))
    logger.info("Job created", extra={"job_id": job.id, "job": job.name})
    return job


def update_job(db: Session, job_id: int, data: JobUpdate) -> Job:
    job = get_job(db, job_id)
    updates = data.model_dump(exclude_unset=True)
    for key in NON_NULLABLE_FIELDS:
        if key in updates and updates[key] is None:
            updates.pop(key)

    if "name" in updates and updates["name"].lower() != job.name.lower():
        _ensure_unique_name(db, updates["name"], exclude_id=job.id)

    command = updates["command"] if "command" in updates else job.command
    script_path = updates["script_path"] if "script_path" in updates else job.script_path
    try:
        validate_job_target(command, script_path)
    except ValueError as exc:
        raise ValidationError(str(exc)) from exc

    for key, value in updates.items():
        setattr(job, key, value)
    db.commit()
    db.refresh(job)
    event_manager.broadcast("job.updated", _event_payload(job))
    logger.info("Job updated", extra={"job_id": job.id, "fields": sorted(updates)})
    return job


def find_workflows_using_job(db: Session, job_id: int) -> List[Workflow]:
    result = []
    for workflow in db.scalars(select(Workflow)):
        nodes = (workflow.definition or {}).get("nodes", [])
        if any(int(node.get("job_id", 0) or 0) == job_id for node in nodes if isinstance(node, dict)):
            result.append(workflow)
    return result


def active_execution_ids(db: Session, job_id: int) -> List[int]:
    return list(
        db.scalars(
            select(Execution.id).where(
                Execution.job_id == job_id,
                Execution.status.in_([ExecutionStatus.PENDING, ExecutionStatus.RUNNING]),
            )
        )
    )


def _remove_job_from_workflows(db: Session, job_id: int, workflows: Sequence[Workflow]) -> None:
    for workflow in workflows:
        definition = dict(workflow.definition or {})
        nodes = [node for node in definition.get("nodes", []) if int(node.get("job_id", 0) or 0) != job_id]
        remaining = {node.get("id") for node in nodes}
        edges = [
            edge
            for edge in definition.get("edges", [])
            if edge.get("source") in remaining and edge.get("target") in remaining
        ]
        workflow.definition = {"nodes": nodes, "edges": edges}
        event_manager.broadcast("workflow.updated", {"id": workflow.id, "name": workflow.name})


def delete_job(db: Session, job_id: int, *, force: bool = False) -> None:
    """Delete a job, its schedules and execution history.

    Without ``force`` the deletion is refused while the job is referenced by a
    workflow or has queued/running executions. With ``force`` the job's nodes
    are removed from workflows (callers must cancel active executions first).
    """
    job = get_job(db, job_id)
    workflows = find_workflows_using_job(db, job_id)
    if workflows and not force:
        names = ", ".join(sorted(workflow.name for workflow in workflows))
        raise ConflictError(f"Job is used by workflow(s): {names}. Remove it from them or delete with force=true.")
    if active_execution_ids(db, job_id) and not force:
        raise ConflictError("Job has pending or running executions. Cancel them first or delete with force=true.")

    if workflows:
        _remove_job_from_workflows(db, job_id, workflows)
    for schedule in list(job.schedules):
        scheduler.remove_job(schedule.id)
    payload = _event_payload(job)
    db.delete(job)
    db.commit()
    remove_job_venv(job_id)
    event_manager.broadcast("job.deleted", payload)
    logger.info("Job deleted", extra={"job_id": job_id})


def _unique_copy_name(db: Session, name: str) -> str:
    base = f"{name[:240]} (copy)"
    candidate = base
    counter = 2
    while db.scalar(select(Job.id).where(func.lower(Job.name) == candidate.lower())) is not None:
        candidate = f"{name[:236]} (copy {counter})"
        counter += 1
    return candidate


def clone_job(db: Session, job_id: int, name: Optional[str] = None) -> Job:
    source = get_job(db, job_id)
    if name and name.strip():
        new_name = name.strip()
        _ensure_unique_name(db, new_name)
    else:
        new_name = _unique_copy_name(db, source.name)
    clone = Job(
        name=new_name,
        description=source.description,
        job_type=source.job_type,
        command=source.command,
        script_path=source.script_path,
        working_dir=source.working_dir,
        env_vars=dict(source.env_vars or {}),
        project=source.project,
        is_active=source.is_active,
        timeout=source.timeout,
        max_retries=source.max_retries,
        retry_delay=source.retry_delay,
    )
    db.add(clone)
    db.commit()
    db.refresh(clone)
    event_manager.broadcast("job.created", _event_payload(clone))
    logger.info("Job cloned", extra={"source_job_id": job_id, "job_id": clone.id})
    return clone
