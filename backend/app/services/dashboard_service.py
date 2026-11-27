"""Aggregated statistics for the dashboard and host/system information."""

import platform
import sys
from datetime import date, datetime, timedelta
from typing import Dict, List

from sqlalchemy import func, select
from sqlalchemy.orm import Session, defer, joinedload

from app.config import settings
from app.engine.executor import executor
from app.engine.runners import runner_availability
from app.engine.scheduler import scheduler
from app.models.execution import Execution, ExecutionStatus
from app.models.job import Job
from app.models.schedule import Schedule
from app.models.workflow import Workflow
from app.schemas.dashboard import (
    DailyExecutionStats,
    DashboardStats,
    RunnerInfo,
    SystemInfo,
    UpcomingRun,
)
from app.schemas.execution import ExecutionRead
from app.utils.datetime_utils import start_of_day, utcnow


def _count(db: Session, model: type, *conditions: object) -> int:
    query = select(func.count()).select_from(model)
    if conditions:
        query = query.where(*conditions)  # type: ignore[arg-type]
    return int(db.scalar(query) or 0)


def _date_key(value: object) -> str:
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return str(value)[:10]


def get_stats(db: Session) -> DashboardStats:
    now = utcnow()
    today = start_of_day(now)
    week_start = today - timedelta(days=6)

    today_counts: Dict[ExecutionStatus, int] = {
        status: int(count)
        for status, count in db.execute(
            select(Execution.status, func.count(Execution.id))
            .where(Execution.created_at >= today)
            .group_by(Execution.status)
        ).all()
    }

    days: Dict[str, Dict[str, int]] = {
        (week_start + timedelta(days=offset)).date().isoformat(): {
            "total": 0,
            "success": 0,
            "failed": 0,
            "cancelled": 0,
        }
        for offset in range(7)
    }
    week_rows = db.execute(
        select(func.date(Execution.created_at), Execution.status, func.count(Execution.id))
        .where(Execution.created_at >= week_start)
        .group_by(func.date(Execution.created_at), Execution.status)
    ).all()
    week_success = week_failed = 0
    for day_value, status, count in week_rows:
        key = _date_key(day_value)
        bucket = days.setdefault(key, {"total": 0, "success": 0, "failed": 0, "cancelled": 0})
        bucket["total"] += int(count)
        if status == ExecutionStatus.SUCCESS:
            bucket["success"] += int(count)
            week_success += int(count)
        elif status == ExecutionStatus.FAILED:
            bucket["failed"] += int(count)
            week_failed += int(count)
        elif status == ExecutionStatus.CANCELLED:
            bucket["cancelled"] += int(count)

    finished = week_success + week_failed
    success_rate = round(week_success * 100.0 / finished, 1) if finished else None
    avg_duration = db.scalar(
        select(func.avg(Execution.duration_seconds)).where(
            Execution.created_at >= week_start,
            Execution.status == ExecutionStatus.SUCCESS,
        )
    )

    recent = db.scalars(
        select(Execution)
        .options(joinedload(Execution.job), defer(Execution.stdout), defer(Execution.stderr))
        .order_by(Execution.id.desc())
        .limit(10)
    ).all()

    upcoming_rows = db.scalars(
        select(Schedule)
        .options(joinedload(Schedule.job), joinedload(Schedule.workflow))
        .where(Schedule.is_enabled.is_(True), Schedule.next_run.is_not(None))
        .order_by(Schedule.next_run)
        .limit(5)
    ).unique().all()
    upcoming: List[UpcomingRun] = []
    for schedule in upcoming_rows:
        if schedule.next_run is None:
            continue
        upcoming.append(
            UpcomingRun(
                schedule_id=schedule.id,
                target_type=schedule.target_type,
                target_id=int(schedule.workflow_id or schedule.job_id or 0),
                target_name=schedule.target_name,
                next_run=schedule.next_run,
                cron_expression=schedule.cron_expression,
                interval_seconds=schedule.interval_seconds,
            )
        )

    return DashboardStats(
        total_jobs=_count(db, Job),
        active_jobs=_count(db, Job, Job.is_active.is_(True)),
        total_workflows=_count(db, Workflow),
        total_schedules=_count(db, Schedule),
        active_schedules=_count(db, Schedule, Schedule.is_enabled.is_(True)),
        running_executions=_count(db, Execution, Execution.status == ExecutionStatus.RUNNING),
        pending_executions=_count(db, Execution, Execution.status == ExecutionStatus.PENDING),
        executions_today=sum(today_counts.values()),
        succeeded_today=today_counts.get(ExecutionStatus.SUCCESS, 0),
        failed_today=today_counts.get(ExecutionStatus.FAILED, 0),
        success_rate=success_rate,
        avg_duration_seconds=round(float(avg_duration), 2) if avg_duration is not None else None,
        executions_by_day=[
            DailyExecutionStats(date=key, **values) for key, values in sorted(days.items())
        ],
        recent_executions=[ExecutionRead.model_validate(execution) for execution in recent],
        upcoming_runs=upcoming,
    )


def get_system_info(db: Session) -> SystemInfo:
    return SystemInfo(
        name=settings.PROJECT_NAME,
        version=settings.VERSION,
        platform=f"{platform.system()} {platform.release()}",
        python_version=sys.version.split()[0],
        database=db.get_bind().dialect.name,
        scheduler_enabled=settings.SCHEDULER_ENABLED,
        scheduler_running=scheduler.running,
        scheduled_jobs=len(scheduler.get_jobs()),
        max_workers=settings.SCHEDULER_MAX_WORKERS,
        running_executions=executor.running_count,
        execution_timeout=settings.EXECUTION_TIMEOUT,
        runners=[RunnerInfo(**item) for item in runner_availability()],  # type: ignore[arg-type]
    )
