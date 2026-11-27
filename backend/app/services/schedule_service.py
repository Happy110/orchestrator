"""Schedule CRUD, synchronisation with APScheduler and the scheduled-run callback."""

from datetime import datetime
from typing import Any, Dict, List, Optional

from apscheduler.events import EVENT_JOB_MAX_INSTANCES, EVENT_JOB_MISSED, JobEvent
from apscheduler.triggers.base import BaseTrigger
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.v1.sse import event_manager
from app.config import settings
from app.database import SessionLocal
from app.engine.executor import executor
from app.engine.scheduler import parse_schedule_job_id, scheduler
from app.engine.triggers import (
    TriggerError,
    build_trigger,
    describe_schedule,
    next_fire_times,
    validate_timezone,
)
from app.engine.workflow_engine import workflow_engine
from app.exceptions import NotFoundError, ValidationError
from app.models.execution import TriggerType
from app.models.job import Job
from app.models.schedule import Schedule
from app.models.workflow import Workflow
from app.schemas.schedule import (
    ScheduleCreate,
    SchedulePreviewRequest,
    SchedulePreviewResponse,
    ScheduleRead,
    ScheduleUpdate,
)
from app.utils.datetime_utils import utcnow
from app.utils.logging import get_logger

logger = get_logger(__name__)

MAINTENANCE_JOB_ID = "__maintenance_purge_executions__"


# --------------------------------------------------------------------- helpers
def _trigger_for(schedule: Schedule) -> BaseTrigger:
    try:
        return build_trigger(
            schedule.cron_expression,
            schedule.interval_seconds,
            schedule.timezone,
            schedule.start_date,
            schedule.end_date,
        )
    except TriggerError as exc:
        raise ValidationError(str(exc)) from exc


def _event_payload(schedule: Schedule) -> Dict[str, Any]:
    return {
        "id": schedule.id,
        "job_id": schedule.job_id,
        "workflow_id": schedule.workflow_id,
        "is_enabled": schedule.is_enabled,
        "next_run": schedule.next_run,
        "last_run": schedule.last_run,
    }


def to_read(schedule: Schedule) -> ScheduleRead:
    read = ScheduleRead.model_validate(schedule)
    read.description = describe_schedule(schedule.cron_expression, schedule.interval_seconds)
    return read


def _sync_with_scheduler(schedule: Schedule, trigger: Optional[BaseTrigger] = None) -> None:
    """Register/unregister the schedule in APScheduler and refresh ``next_run``."""
    if not schedule.is_enabled:
        scheduler.remove_job(schedule.id)
        schedule.next_run = None
        return
    trigger = trigger or _trigger_for(schedule)
    if scheduler.running:
        schedule.next_run = scheduler.add_job(
            schedule.id,
            run_scheduled,
            trigger,
            name=f"schedule {schedule.id} ({schedule.target_type})",
        )
    else:
        upcoming = next_fire_times(trigger, 1)
        schedule.next_run = upcoming[0] if upcoming else None


def _validate_target(db: Session, job_id: Optional[int], workflow_id: Optional[int]) -> None:
    if job_id is not None and db.get(Job, job_id) is None:
        raise ValidationError(f"Job {job_id} does not exist")
    if workflow_id is not None and db.get(Workflow, workflow_id) is None:
        raise ValidationError(f"Workflow {workflow_id} does not exist")


def _check_dates(start: Optional[datetime], end: Optional[datetime]) -> None:
    if start and end and end <= start:
        raise ValidationError("'end_date' must be after 'start_date'")


def _tz(name: Optional[str]) -> str:
    try:
        return validate_timezone(name)
    except TriggerError as exc:
        raise ValidationError(str(exc)) from exc


# ------------------------------------------------------------------------ CRUD
def list_schedules(
    db: Session,
    *,
    job_id: Optional[int] = None,
    workflow_id: Optional[int] = None,
    is_enabled: Optional[bool] = None,
) -> List[Schedule]:
    query = select(Schedule).options(joinedload(Schedule.job), joinedload(Schedule.workflow))
    if job_id is not None:
        query = query.where(Schedule.job_id == job_id)
    if workflow_id is not None:
        query = query.where(Schedule.workflow_id == workflow_id)
    if is_enabled is not None:
        query = query.where(Schedule.is_enabled.is_(is_enabled))
    query = query.order_by(Schedule.id)
    return list(db.scalars(query).unique())


def get_schedule(db: Session, schedule_id: int) -> Schedule:
    schedule = db.get(Schedule, schedule_id)
    if schedule is None:
        raise NotFoundError(f"Schedule {schedule_id} not found")
    return schedule


def create_schedule(db: Session, data: ScheduleCreate) -> Schedule:
    _validate_target(db, data.job_id, data.workflow_id)
    _check_dates(data.start_date, data.end_date)
    schedule = Schedule(
        job_id=data.job_id,
        workflow_id=data.workflow_id,
        cron_expression=data.cron_expression,
        interval_seconds=data.interval_seconds,
        start_date=data.start_date,
        end_date=data.end_date,
        timezone=_tz(data.timezone),
        is_enabled=data.is_enabled,
    )
    trigger = _trigger_for(schedule)
    db.add(schedule)
    db.flush()
    _sync_with_scheduler(schedule, trigger)
    db.commit()
    db.refresh(schedule)
    event_manager.broadcast("schedule.created", _event_payload(schedule))
    logger.info("Schedule created", extra={"schedule_id": schedule.id, "next_run": schedule.next_run})
    return schedule


def update_schedule(db: Session, schedule_id: int, data: ScheduleUpdate) -> Schedule:
    schedule = get_schedule(db, schedule_id)
    updates = data.model_dump(exclude_unset=True)

    new_job = updates.get("job_id")
    new_workflow = updates.get("workflow_id")
    if new_job is not None and new_workflow is not None:
        raise ValidationError("Provide either 'job_id' or 'workflow_id', not both")
    if new_job is not None:
        _validate_target(db, new_job, None)
        schedule.job_id, schedule.workflow_id = new_job, None
    elif new_workflow is not None:
        _validate_target(db, None, new_workflow)
        schedule.job_id, schedule.workflow_id = None, new_workflow

    new_cron = updates.get("cron_expression")
    new_interval = updates.get("interval_seconds")
    if new_cron is not None and new_interval is not None:
        raise ValidationError("Provide either 'cron_expression' or 'interval_seconds', not both")
    if new_cron is not None:
        schedule.cron_expression, schedule.interval_seconds = new_cron, None
    elif new_interval is not None:
        schedule.cron_expression, schedule.interval_seconds = None, new_interval

    if "start_date" in updates:
        schedule.start_date = updates["start_date"]
    if "end_date" in updates:
        schedule.end_date = updates["end_date"]
    if updates.get("timezone"):
        schedule.timezone = _tz(updates["timezone"])
    if updates.get("is_enabled") is not None:
        schedule.is_enabled = bool(updates["is_enabled"])
    _check_dates(schedule.start_date, schedule.end_date)

    trigger = _trigger_for(schedule)
    _sync_with_scheduler(schedule, trigger)
    db.commit()
    db.refresh(schedule)
    event_manager.broadcast("schedule.updated", _event_payload(schedule))
    return schedule


def delete_schedule(db: Session, schedule_id: int) -> None:
    schedule = get_schedule(db, schedule_id)
    scheduler.remove_job(schedule.id)
    payload = _event_payload(schedule)
    db.delete(schedule)
    db.commit()
    event_manager.broadcast("schedule.deleted", payload)


def enable_schedule(db: Session, schedule_id: int) -> Schedule:
    schedule = get_schedule(db, schedule_id)
    trigger = _trigger_for(schedule)
    schedule.is_enabled = True
    if scheduler.running and scheduler.get_job(schedule.id) is not None:
        schedule.next_run = scheduler.resume_job(schedule.id)
    else:
        _sync_with_scheduler(schedule, trigger)
    db.commit()
    db.refresh(schedule)
    event_manager.broadcast("schedule.updated", _event_payload(schedule))
    return schedule


def disable_schedule(db: Session, schedule_id: int) -> Schedule:
    schedule = get_schedule(db, schedule_id)
    schedule.is_enabled = False
    scheduler.pause_job(schedule.id)
    schedule.next_run = None
    db.commit()
    db.refresh(schedule)
    event_manager.broadcast("schedule.updated", _event_payload(schedule))
    return schedule


def preview(data: SchedulePreviewRequest) -> SchedulePreviewResponse:
    try:
        trigger = build_trigger(
            data.cron_expression,
            data.interval_seconds,
            data.timezone,
            data.start_date,
            data.end_date,
        )
    except TriggerError as exc:
        raise ValidationError(str(exc)) from exc
    return SchedulePreviewResponse(
        description=describe_schedule(data.cron_expression, data.interval_seconds),
        next_runs=next_fire_times(trigger, data.count),
    )


# ------------------------------------------------------------- scheduler glue
async def run_scheduled(schedule_id: int) -> None:
    """APScheduler callback: start the schedule's job or workflow and wait for it."""
    execution_id: Optional[int] = None
    workflow_execution_id: Optional[int] = None
    with SessionLocal() as db:
        schedule = db.get(Schedule, schedule_id)
        if schedule is None or not schedule.is_enabled:
            scheduler.remove_job(schedule_id)
            return
        schedule.last_run = utcnow()
        schedule.next_run = scheduler.get_next_run_time(schedule_id)
        db.commit()
        event_manager.broadcast("schedule.updated", _event_payload(schedule))

        if schedule.job_id is not None:
            job = schedule.job
            if job is None or not job.is_active:
                logger.info("Skipping scheduled run of inactive job", extra={"schedule_id": schedule_id})
                return
            execution_id = executor.create_execution(db, job, TriggerType.SCHEDULED).id
        else:
            workflow = schedule.workflow
            if workflow is None or not workflow.is_active:
                logger.info("Skipping scheduled run of inactive workflow", extra={"schedule_id": schedule_id})
                return
            workflow_execution_id = workflow_engine.create_execution(db, workflow, "scheduled").id

    if execution_id is not None:
        await executor.run_execution(execution_id)
    elif workflow_execution_id is not None:
        await workflow_engine.run(workflow_execution_id)


def _on_scheduler_event(event: JobEvent) -> None:
    """Keep ``next_run`` accurate when runs are missed or skipped."""
    schedule_id = parse_schedule_job_id(event.job_id or "")
    if schedule_id is None:
        return
    try:
        with SessionLocal() as db:
            schedule = db.get(Schedule, schedule_id)
            if schedule is None:
                return
            schedule.next_run = scheduler.get_next_run_time(schedule_id)
            db.commit()
            event_manager.broadcast("schedule.updated", _event_payload(schedule))
    except Exception:  # noqa: BLE001
        logger.exception("Failed to refresh schedule after scheduler event", extra={"schedule_id": schedule_id})


async def _purge_old_executions() -> None:
    from app.services.execution_service import purge_old_executions

    purge_old_executions(settings.EXECUTION_RETENTION_DAYS)


def sync_all(db: Session) -> int:
    """Register every enabled schedule with APScheduler (startup)."""
    count = 0
    for schedule in db.scalars(select(Schedule).where(Schedule.is_enabled.is_(True))):
        try:
            _sync_with_scheduler(schedule)
            count += 1
        except ValidationError as exc:
            logger.error(
                "Disabling schedule with invalid trigger",
                extra={"schedule_id": schedule.id, "error": exc.message},
            )
            schedule.is_enabled = False
            schedule.next_run = None
    db.commit()
    return count


def start_scheduler(db: Session) -> None:
    scheduler.add_listener(_on_scheduler_event, EVENT_JOB_MISSED | EVENT_JOB_MAX_INSTANCES)
    scheduler.start()
    count = sync_all(db)
    if settings.EXECUTION_RETENTION_DAYS > 0:
        scheduler.add_system_job(
            MAINTENANCE_JOB_ID,
            _purge_old_executions,
            CronTrigger(hour=3, minute=17, timezone="UTC"),
        )
    logger.info("Schedules loaded", extra={"count": count})
