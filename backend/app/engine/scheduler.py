"""APScheduler wrapper.

The database is the source of truth for schedules: the in-memory APScheduler
job store is rebuilt from enabled schedules at startup
(see ``schedule_service.start_scheduler``). Run a single scheduler instance
per database (``SCHEDULER_ENABLED=false`` on additional API replicas).
"""

import asyncio
from datetime import datetime
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple

import pytz
from apscheduler.events import (
    EVENT_JOB_ERROR,
    EVENT_JOB_MAX_INSTANCES,
    EVENT_JOB_MISSED,
    JobEvent,
    JobExecutionEvent,
)
from apscheduler.job import Job as APSJob
from apscheduler.jobstores.base import JobLookupError
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.base import BaseTrigger

from app.utils.datetime_utils import to_naive_utc
from app.utils.logging import get_logger

logger = get_logger(__name__)

SCHEDULE_JOB_PREFIX = "schedule-"


def schedule_job_id(schedule_id: int) -> str:
    return f"{SCHEDULE_JOB_PREFIX}{schedule_id}"


def parse_schedule_job_id(job_id: str) -> Optional[int]:
    if not job_id.startswith(SCHEDULE_JOB_PREFIX):
        return None
    try:
        return int(job_id[len(SCHEDULE_JOB_PREFIX):])
    except ValueError:
        return None


class OrchestratorScheduler:
    """Thin, thread-safe facade over :class:`AsyncIOScheduler`."""

    def __init__(self) -> None:
        self._scheduler: Optional[AsyncIOScheduler] = None
        self._listeners: List[Tuple[Callable[[JobEvent], None], int]] = []

    @property
    def running(self) -> bool:
        return self._scheduler is not None and bool(self._scheduler.running)

    def start(self) -> None:
        """Start the scheduler on the current event loop (call from async code)."""
        if self.running:
            return
        loop = asyncio.get_running_loop()
        self._scheduler = AsyncIOScheduler(
            event_loop=loop,
            timezone=pytz.utc,
            job_defaults={
                "coalesce": True,  # collapse missed runs into one
                "max_instances": 1,  # never overlap runs of the same schedule
                "misfire_grace_time": 300,
            },
        )
        self._scheduler.add_listener(
            self._log_event, EVENT_JOB_ERROR | EVENT_JOB_MISSED | EVENT_JOB_MAX_INSTANCES
        )
        for callback, mask in self._listeners:
            self._scheduler.add_listener(callback, mask)
        self._scheduler.start()
        logger.info("Scheduler started")

    def shutdown(self, wait: bool = False) -> None:
        if self._scheduler is not None and self._scheduler.running:
            self._scheduler.shutdown(wait=wait)
            logger.info("Scheduler stopped")
        self._scheduler = None

    def add_listener(self, callback: Callable[[JobEvent], None], mask: int) -> None:
        if (callback, mask) in self._listeners:
            return
        self._listeners.append((callback, mask))
        if self._scheduler is not None:
            self._scheduler.add_listener(callback, mask)

    def add_job(
        self,
        schedule_id: int,
        func: Callable[..., Any],
        trigger: BaseTrigger,
        *,
        args: Optional[Sequence[Any]] = None,
        name: Optional[str] = None,
    ) -> Optional[datetime]:
        """Add or replace the job for a schedule. Returns the next run time (naive UTC)."""
        scheduler = self._require()
        job = scheduler.add_job(
            func,
            trigger=trigger,
            args=list(args) if args is not None else [schedule_id],
            id=schedule_job_id(schedule_id),
            name=name or schedule_job_id(schedule_id),
            replace_existing=True,
        )
        return to_naive_utc(getattr(job, "next_run_time", None))

    def add_system_job(self, job_id: str, func: Callable[..., Any], trigger: BaseTrigger) -> None:
        self._require().add_job(func, trigger=trigger, id=job_id, name=job_id, replace_existing=True)

    def remove_job(self, schedule_id: int) -> bool:
        if self._scheduler is None:
            return False
        try:
            self._scheduler.remove_job(schedule_job_id(schedule_id))
            return True
        except JobLookupError:
            return False

    def pause_job(self, schedule_id: int) -> bool:
        if self._scheduler is None:
            return False
        try:
            self._scheduler.pause_job(schedule_job_id(schedule_id))
            return True
        except JobLookupError:
            return False

    def resume_job(self, schedule_id: int) -> Optional[datetime]:
        """Resume a paused job; returns its next run time (None if it will never fire again)."""
        if self._scheduler is None:
            return None
        try:
            job = self._scheduler.resume_job(schedule_job_id(schedule_id))
        except JobLookupError:
            return None
        return to_naive_utc(getattr(job, "next_run_time", None)) if job is not None else None

    def get_job(self, schedule_id: int) -> Optional[APSJob]:
        if self._scheduler is None:
            return None
        return self._scheduler.get_job(schedule_job_id(schedule_id))

    def get_next_run_time(self, schedule_id: int) -> Optional[datetime]:
        job = self.get_job(schedule_id)
        if job is None:
            return None
        return to_naive_utc(getattr(job, "next_run_time", None))

    def get_jobs(self) -> List[Dict[str, Any]]:
        if self._scheduler is None:
            return []
        return [
            {
                "id": job.id,
                "name": job.name,
                "next_run_time": to_naive_utc(getattr(job, "next_run_time", None)),
                "trigger": str(job.trigger),
            }
            for job in self._scheduler.get_jobs()
        ]

    def _require(self) -> AsyncIOScheduler:
        if self._scheduler is None:
            raise RuntimeError("Scheduler is not running")
        return self._scheduler

    @staticmethod
    def _log_event(event: JobEvent) -> None:
        if event.code == EVENT_JOB_ERROR and isinstance(event, JobExecutionEvent):
            logger.error(
                "Scheduled job raised an exception",
                extra={"job_id": event.job_id, "error": repr(event.exception)},
            )
        elif event.code == EVENT_JOB_MISSED:
            logger.warning("Scheduled run missed", extra={"job_id": event.job_id})
        elif event.code == EVENT_JOB_MAX_INSTANCES:
            logger.warning(
                "Scheduled run skipped: previous run still in progress",
                extra={"job_id": event.job_id},
            )


scheduler = OrchestratorScheduler()
