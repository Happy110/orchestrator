"""Job execution dispatch.

Lifecycle of an execution::

    pending --(slot acquired)--> running --> success | failed | cancelled

* At most ``SCHEDULER_MAX_WORKERS`` executions run concurrently; the rest
  wait (status ``pending``) for a free slot.
* Failed attempts are retried automatically up to ``job.max_retries`` times,
  waiting ``job.retry_delay`` seconds in between (same execution record).
* Output is streamed to SSE subscribers (``execution.log`` events) and kept
  in memory while running; it is persisted when the execution finishes.
* Cancellation cancels the asyncio task, which terminates the process tree.
"""

import asyncio
from dataclasses import dataclass, field, replace
from functools import partial
from typing import Any, Dict, List, Optional, Tuple, Union

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.api.v1.sse import event_manager
from app.config import settings
from app.database import SessionLocal
from app.engine.runners import get_runner_class
from app.engine.runners.base import (
    SYSTEM_PREFIX,
    ExecutionContext,
    JobSpec,
    OutputBuffer,
    RunnerError,
    RunnerTimeoutError,
)
from app.exceptions import NotFoundError
from app.models.execution import Execution, ExecutionStatus, TriggerType
from app.models.job import Job
from app.schemas.execution import ExecutionRead
from app.services.variable_service import resolve_variables
from app.utils.datetime_utils import utcnow
from app.utils.encryption import mask_in_text
from app.utils.logging import get_logger

logger = get_logger(__name__)


def serialize_execution(execution: Execution) -> Dict[str, Any]:
    return ExecutionRead.model_validate(execution).model_dump(mode="json")


@dataclass
class LiveExecution:
    """In-memory state of an execution that is queued or running in this process."""

    execution_id: int
    stdout: OutputBuffer
    stderr: OutputBuffer
    secrets: List[str] = field(default_factory=list)
    retry_count: int = 0

    def buffer(self, stream: str) -> OutputBuffer:
        return self.stderr if stream == "stderr" else self.stdout


class ExecutionManager:
    def __init__(self) -> None:
        self._live: Dict[int, LiveExecution] = {}
        self._tasks: Dict[int, "asyncio.Task[Any]"] = {}
        self._cancel_reasons: Dict[int, str] = {}
        self._semaphore: Optional[asyncio.Semaphore] = None
        self._semaphore_loop: Optional[asyncio.AbstractEventLoop] = None

    # ------------------------------------------------------------------ state
    @property
    def active_count(self) -> int:
        return sum(1 for task in self._tasks.values() if not task.done())

    @property
    def running_count(self) -> int:
        return len(self._live)

    def is_active(self, execution_id: int) -> bool:
        task = self._tasks.get(execution_id)
        return task is not None and not task.done()

    def get_live(self, execution_id: int) -> Optional[LiveExecution]:
        return self._live.get(execution_id)

    def set_cancel_reason(self, execution_id: int, reason: str) -> None:
        self._cancel_reasons[execution_id] = reason

    def _get_semaphore(self) -> asyncio.Semaphore:
        loop = asyncio.get_running_loop()
        if self._semaphore is None or self._semaphore_loop is not loop:
            self._semaphore = asyncio.Semaphore(max(1, settings.SCHEDULER_MAX_WORKERS))
            self._semaphore_loop = loop
        return self._semaphore

    # ------------------------------------------------------ creation / launch
    def create_execution(
        self,
        db: Session,
        job: Job,
        trigger: TriggerType = TriggerType.MANUAL,
        *,
        workflow_execution_id: Optional[int] = None,
        node_id: Optional[str] = None,
        retry_of_id: Optional[int] = None,
    ) -> Execution:
        """Persist a new ``pending`` execution and announce it."""
        execution = Execution(
            job_id=job.id,
            job_name_snapshot=job.name,
            status=ExecutionStatus.PENDING,
            trigger=trigger,
            workflow_execution_id=workflow_execution_id,
            node_id=node_id,
            retry_of_id=retry_of_id,
            stdout="",
            stderr="",
            retry_count=0,
        )
        db.add(execution)
        db.commit()
        db.refresh(execution)
        event_manager.broadcast("execution.created", serialize_execution(execution))
        logger.info(
            "Execution queued",
            extra={"execution_id": execution.id, "job_id": job.id, "trigger": trigger.value},
        )
        return execution

    def launch(self, execution_id: int) -> "asyncio.Task[ExecutionStatus]":
        """Run an execution in the background (must be called on the event loop)."""
        task = asyncio.get_running_loop().create_task(
            self.run_execution(execution_id), name=f"execution-{execution_id}"
        )
        self._tasks[execution_id] = task
        return task

    # ---------------------------------------------------------------- running
    async def run_execution(self, execution_id: int) -> ExecutionStatus:
        """Run an execution to completion and return its final status. Never raises."""
        task = asyncio.current_task()
        if task is not None:
            self._tasks[execution_id] = task
        live = LiveExecution(
            execution_id=execution_id,
            stdout=OutputBuffer(settings.MAX_OUTPUT_CHARS),
            stderr=OutputBuffer(settings.MAX_OUTPUT_CHARS),
        )
        self._live[execution_id] = live
        try:
            async with self._get_semaphore():
                prepared = self._mark_running(execution_id, live)
                if prepared is None:
                    return self._current_status(execution_id)
                job, context, variables = prepared
                return await self._run_attempts(live, job, context, variables)
        except asyncio.CancelledError:
            reason = self._cancel_reasons.pop(execution_id, None) or "Execution cancelled"
            self._system_message(live, reason, stream="stderr")
            self._finalize(execution_id, live, ExecutionStatus.CANCELLED, error_message=reason)
            return ExecutionStatus.CANCELLED
        except Exception as exc:  # noqa: BLE001
            logger.exception("Unexpected error while running execution", extra={"execution_id": execution_id})
            self._finalize(execution_id, live, ExecutionStatus.FAILED, error_message=f"Internal error: {exc}")
            return ExecutionStatus.FAILED
        finally:
            self._live.pop(execution_id, None)
            self._cancel_reasons.pop(execution_id, None)
            if self._tasks.get(execution_id) is task:
                self._tasks.pop(execution_id, None)

    def _mark_running(
        self, execution_id: int, live: LiveExecution
    ) -> Optional[Tuple[JobSpec, ExecutionContext, Dict[str, str]]]:
        with SessionLocal() as db:
            execution = db.get(Execution, execution_id)
            if execution is None:
                logger.warning("Execution disappeared before it started", extra={"execution_id": execution_id})
                return None
            if execution.status.is_terminal:
                return None  # cancelled while queued
            job = execution.job
            if job is None:
                self._apply_final(db, execution, live, ExecutionStatus.FAILED, error_message="Job no longer exists")
                return None
            if not job.is_active:
                self._apply_final(db, execution, live, ExecutionStatus.FAILED, error_message="Job is inactive")
                return None
            try:
                variables, secrets = resolve_variables(db, job.project)
            except Exception as exc:  # noqa: BLE001
                self._apply_final(
                    db, execution, live, ExecutionStatus.FAILED, error_message=f"Failed to resolve variables: {exc}"
                )
                return None
            live.secrets = secrets
            execution.status = ExecutionStatus.RUNNING
            execution.started_at = utcnow()
            db.commit()
            event_manager.broadcast("execution.updated", serialize_execution(execution))
            logger.info(
                "Execution started",
                extra={"execution_id": execution.id, "job_id": job.id, "job_type": job.job_type.value},
            )
            spec = JobSpec.from_model(job)
            context = ExecutionContext(
                id=execution.id,
                trigger=execution.trigger.value,
                workflow_execution_id=execution.workflow_execution_id,
                node_id=execution.node_id,
                retry_count=0,
            )
            return spec, context, variables

    async def _run_attempts(
        self,
        live: LiveExecution,
        job: JobSpec,
        context: ExecutionContext,
        variables: Dict[str, str],
    ) -> ExecutionStatus:
        try:
            runner_cls = get_runner_class(job.job_type)
        except RunnerError as exc:
            self._finalize(context.id, live, ExecutionStatus.FAILED, error_message=str(exc))
            return ExecutionStatus.FAILED

        timeout = job.timeout or settings.EXECUTION_TIMEOUT or None
        max_attempts = 1 + max(0, job.max_retries)
        attempt = 0
        while True:
            runner = runner_cls(
                timeout=timeout,
                on_output=partial(self._on_output, live),
                max_output_chars=settings.MAX_OUTPUT_CHARS,
            )
            exit_code: Optional[int] = None
            try:
                result = await runner.run(job, replace(context, retry_count=attempt), variables)
                exit_code = result.exit_code
                if not runner.streamed:
                    self._on_output(live, "stdout", result.stdout)
                    self._on_output(live, "stderr", result.stderr)
                if exit_code == 0:
                    self._finalize(context.id, live, ExecutionStatus.SUCCESS, exit_code=0)
                    return ExecutionStatus.SUCCESS
                error_message = f"Process exited with code {exit_code}"
            except RunnerTimeoutError as exc:
                exit_code = exc.exit_code
                error_message = str(exc)
            except RunnerError as exc:
                exit_code = exc.exit_code
                error_message = str(exc)
                self._system_message(live, f"Error: {exc}", stream="stderr")

            attempt += 1
            if attempt < max_attempts:
                live.retry_count = attempt
                self._system_message(
                    live,
                    f"Attempt {attempt} failed ({error_message}). "
                    f"Retrying in {job.retry_delay}s (retry {attempt} of {job.max_retries})",
                )
                self._update_retry_count(context.id, attempt)
                if job.retry_delay > 0:
                    await asyncio.sleep(job.retry_delay)
                self._system_message(live, f"Starting retry {attempt} of {job.max_retries}")
                continue

            self._finalize(
                context.id, live, ExecutionStatus.FAILED, exit_code=exit_code, error_message=error_message
            )
            return ExecutionStatus.FAILED

    # ----------------------------------------------------------------- output
    def _on_output(self, live: LiveExecution, stream: str, text: str) -> None:
        if not text:
            return
        masked = mask_in_text(text, live.secrets)
        buffer = live.buffer(stream)
        offset = buffer.total
        buffer.append(masked)
        event_manager.broadcast(
            "execution.log",
            {"execution_id": live.execution_id, "stream": stream, "offset": offset, "data": masked},
        )

    def _system_message(self, live: LiveExecution, message: str, stream: str = "stdout") -> None:
        self._on_output(live, stream, f"{SYSTEM_PREFIX} {message}\n")

    # ----------------------------------------------------------- persistence
    def _update_retry_count(self, execution_id: int, retry_count: int) -> None:
        try:
            with SessionLocal() as db:
                execution = db.get(Execution, execution_id)
                if execution is None:
                    return
                execution.retry_count = retry_count
                db.commit()
                event_manager.broadcast("execution.updated", serialize_execution(execution))
        except Exception:  # noqa: BLE001
            logger.exception("Failed to update retry count", extra={"execution_id": execution_id})

    def _apply_final(
        self,
        db: Session,
        execution: Execution,
        live: Optional[LiveExecution],
        status: ExecutionStatus,
        *,
        exit_code: Optional[int] = None,
        error_message: Optional[str] = None,
    ) -> None:
        now = utcnow()
        execution.status = status
        execution.finished_at = now
        execution.duration_seconds = (
            round((now - execution.started_at).total_seconds(), 3) if execution.started_at else None
        )
        execution.exit_code = exit_code
        execution.error_message = error_message
        if live is not None:
            execution.stdout = mask_in_text(live.stdout.getvalue(), live.secrets)
            execution.stderr = mask_in_text(live.stderr.getvalue(), live.secrets)
            execution.retry_count = live.retry_count
        db.commit()
        event_manager.broadcast("execution.updated", serialize_execution(execution))
        logger.info(
            "Execution finished",
            extra={
                "execution_id": execution.id,
                "status": status.value,
                "exit_code": exit_code,
                "duration_seconds": execution.duration_seconds,
            },
        )

    def _finalize(
        self,
        execution_id: int,
        live: Optional[LiveExecution],
        status: ExecutionStatus,
        *,
        exit_code: Optional[int] = None,
        error_message: Optional[str] = None,
    ) -> None:
        try:
            with SessionLocal() as db:
                execution = db.get(Execution, execution_id)
                if execution is None:
                    return
                self._apply_final(db, execution, live, status, exit_code=exit_code, error_message=error_message)
        except Exception:  # noqa: BLE001
            logger.exception("Failed to persist execution result", extra={"execution_id": execution_id})

    def _current_status(self, execution_id: int) -> ExecutionStatus:
        with SessionLocal() as db:
            execution = db.get(Execution, execution_id)
            return execution.status if execution is not None else ExecutionStatus.FAILED

    def ensure_terminal(self, execution_id: int, status: ExecutionStatus, reason: str) -> bool:
        """Force a non-terminal execution into ``status`` (used for orphans). Returns True if changed."""
        with SessionLocal() as db:
            execution = db.get(Execution, execution_id)
            if execution is None or execution.status.is_terminal:
                return False
            self._apply_final(db, execution, None, status, error_message=reason)
            return True

    # ------------------------------------------------------------- control
    async def cancel(self, execution_id: int, reason: str = "Cancelled by user") -> None:
        """Cancel a queued or running execution and wait (briefly) for it to stop."""
        task = self._tasks.get(execution_id)
        if task is not None and not task.done():
            self._cancel_reasons[execution_id] = reason
            task.cancel()
            await asyncio.wait({task}, timeout=20)
        # Covers executions whose task never started, orphans from a previous
        # server process and executions owned by another worker.
        self.ensure_terminal(execution_id, ExecutionStatus.CANCELLED, reason)

    async def shutdown(self, timeout: float = 10.0) -> None:
        """Cancel everything still running (server shutdown)."""
        tasks = []
        for execution_id, task in list(self._tasks.items()):
            if not task.done():
                self._cancel_reasons[execution_id] = "Cancelled: server shutting down"
                task.cancel()
                tasks.append(task)
        if tasks:
            await asyncio.wait(tasks, timeout=timeout)

    def recover_orphans(self, db: Session) -> int:
        """Mark executions left pending/running by a previous process as failed."""
        now = utcnow()
        result = db.execute(
            update(Execution)
            .where(Execution.status.in_([ExecutionStatus.PENDING, ExecutionStatus.RUNNING]))
            .values(
                status=ExecutionStatus.FAILED,
                finished_at=now,
                error_message="Interrupted: the server stopped before this execution finished",
            )
        )
        db.commit()
        count = int(result.rowcount or 0)
        if count:
            logger.warning("Recovered orphaned executions", extra={"count": count})
        return count


executor = ExecutionManager()


async def execute_job(
    job_id: int,
    db: Session,
    trigger: Union[TriggerType, str] = TriggerType.MANUAL,
    *,
    wait: bool = False,
    workflow_execution_id: Optional[int] = None,
    node_id: Optional[str] = None,
    retry_of_id: Optional[int] = None,
) -> Execution:
    """Create an execution for ``job_id`` and run it.

    With ``wait=False`` (default) the execution runs in the background and the
    pending record is returned immediately; with ``wait=True`` the call returns
    once the execution reached a terminal state.
    """
    job = db.get(Job, job_id)
    if job is None:
        raise NotFoundError(f"Job {job_id} not found")
    execution = executor.create_execution(
        db,
        job,
        TriggerType(trigger),
        workflow_execution_id=workflow_execution_id,
        node_id=node_id,
        retry_of_id=retry_of_id,
    )
    if wait:
        await executor.run_execution(execution.id)
        db.refresh(execution)
    else:
        executor.launch(execution.id)
    return execution
