"""Workflow (DAG) orchestration.

A node starts as soon as all of its upstream nodes succeeded; independent
branches run concurrently (bounded by the executor's worker slots). When a
node fails or is cancelled, all of its downstream nodes are *skipped* - they
are recorded as cancelled executions with an explanatory error message.
"""

import asyncio
from typing import Any, Dict, List, Optional, Set, Tuple

from pydantic import ValidationError as PydanticValidationError
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.api.v1.sse import event_manager
from app.database import SessionLocal
from app.engine.executor import executor, serialize_execution
from app.exceptions import NotFoundError
from app.models.execution import Execution, ExecutionStatus, TriggerType
from app.models.job import Job
from app.models.workflow import Workflow, WorkflowExecution
from app.schemas.workflow import WorkflowDefinition, WorkflowExecutionRead
from app.utils.dag import topological_sort, upstream_map
from app.utils.datetime_utils import utcnow
from app.utils.logging import get_logger

logger = get_logger(__name__)

BLOCKING_STATES = {"failed", "cancelled", "skipped"}

Plan = Tuple[List[str], Dict[str, Set[str]], Dict[str, Optional[int]], Dict[str, Optional[int]]]


def serialize_workflow_execution(workflow_execution: WorkflowExecution) -> Dict[str, Any]:
    return WorkflowExecutionRead.model_validate(workflow_execution).model_dump(mode="json")


class WorkflowEngine:
    def __init__(self) -> None:
        self._tasks: Dict[int, "asyncio.Task[Any]"] = {}
        self._cancel_reasons: Dict[int, str] = {}

    def is_active(self, workflow_execution_id: int) -> bool:
        task = self._tasks.get(workflow_execution_id)
        return task is not None and not task.done()

    # ------------------------------------------------------------- creation
    def create_execution(self, db: Session, workflow: Workflow, triggered_by: str = "manual") -> WorkflowExecution:
        workflow_execution = WorkflowExecution(
            workflow_id=workflow.id,
            status=ExecutionStatus.PENDING,
            triggered_by=triggered_by,
        )
        db.add(workflow_execution)
        db.commit()
        db.refresh(workflow_execution)
        event_manager.broadcast("workflow_execution.created", serialize_workflow_execution(workflow_execution))
        logger.info(
            "Workflow execution queued",
            extra={"workflow_execution_id": workflow_execution.id, "workflow_id": workflow.id},
        )
        return workflow_execution

    def launch(self, workflow_execution_id: int) -> "asyncio.Task[ExecutionStatus]":
        task = asyncio.get_running_loop().create_task(
            self.run(workflow_execution_id), name=f"workflow-execution-{workflow_execution_id}"
        )
        self._tasks[workflow_execution_id] = task
        return task

    # -------------------------------------------------------------- running
    async def run(self, workflow_execution_id: int) -> ExecutionStatus:
        """Run a workflow execution to completion. Never raises."""
        task = asyncio.current_task()
        if task is not None:
            self._tasks[workflow_execution_id] = task
        node_tasks: Dict["asyncio.Task[ExecutionStatus]", str] = {}
        node_executions: Dict[str, int] = {}
        node_sub_wf_executions: Dict[str, int] = {}
        states: Dict[str, str] = {}
        node_jobs: Dict[str, Optional[int]] = {}
        node_workflows: Dict[str, Optional[int]] = {}
        errors: List[str] = []
        try:
            plan = self._start(workflow_execution_id)
            if plan is None:
                return self._current_status(workflow_execution_id)
            order, upstream, node_jobs, node_workflows = plan
            states = {node: "pending" for node in order}

            while True:
                for node in order:
                    if states[node] != "pending":
                        continue
                    dependencies = upstream[node]
                    blocked = sorted(dep for dep in dependencies if states[dep] in BLOCKING_STATES)
                    if blocked:
                        states[node] = "skipped"
                        self._record_skipped(
                            workflow_execution_id,
                            node,
                            node_jobs.get(node),
                            f"Skipped: upstream node(s) {', '.join(blocked)} did not succeed",
                        )
                    elif all(states[dep] == "success" for dep in dependencies):
                        job_id = node_jobs.get(node)
                        wf_id = node_workflows.get(node)
                        if job_id is not None:
                            execution_id = self._create_node_execution(workflow_execution_id, node, job_id)
                            if execution_id is None:
                                states[node] = "failed"
                                errors.append(f"Node '{node}': job {job_id} not found")
                                continue
                            states[node] = "running"
                            node_executions[node] = execution_id
                            node_task = asyncio.get_running_loop().create_task(
                                executor.run_execution(execution_id),
                                name=f"workflow-{workflow_execution_id}-node-{node}",
                            )
                        elif wf_id is not None:
                            sub_wf_execution_id = self._create_sub_workflow_execution(wf_id, f"sub-workflow:{workflow_execution_id}")
                            if sub_wf_execution_id is None:
                                states[node] = "failed"
                                errors.append(f"Node '{node}': workflow {wf_id} not found")
                                continue
                            states[node] = "running"
                            node_sub_wf_executions[node] = sub_wf_execution_id
                            node_task = asyncio.get_running_loop().create_task(
                                self.run(sub_wf_execution_id),
                                name=f"workflow-{workflow_execution_id}-subwf-{node}",
                            )
                        else:
                            states[node] = "failed"
                            errors.append(f"Node '{node}': no job_id or workflow_id")
                            continue
                        node_tasks[node_task] = node

                if not node_tasks:
                    break
                done, _ = await asyncio.wait(set(node_tasks), return_when=asyncio.FIRST_COMPLETED)
                for finished in done:
                    node = node_tasks.pop(finished)
                    states[node] = self._task_state(finished)

            status = self._final_status(states)
            summary = self._summary(states)
            message = "; ".join(errors + ([summary] if status != ExecutionStatus.SUCCESS and summary else []))
            self._finish(workflow_execution_id, status, error_message=message or None)
            return status
        except asyncio.CancelledError:
            reason = self._cancel_reasons.pop(workflow_execution_id, None) or "Workflow cancelled"
            await self._cancel_nodes(node_tasks, node_executions, node_sub_wf_executions, reason)
            for node, state in states.items():
                if state == "pending":
                    self._record_skipped(workflow_execution_id, node, node_jobs.get(node), f"Skipped: {reason}")
            self._finish(workflow_execution_id, ExecutionStatus.CANCELLED, error_message=reason)
            return ExecutionStatus.CANCELLED
        except Exception as exc:  # noqa: BLE001
            logger.exception("Workflow execution crashed", extra={"workflow_execution_id": workflow_execution_id})
            await self._cancel_nodes(node_tasks, node_executions, node_sub_wf_executions, "Workflow aborted after an internal error")
            self._finish(workflow_execution_id, ExecutionStatus.FAILED, error_message=f"Internal error: {exc}")
            return ExecutionStatus.FAILED
        finally:
            self._cancel_reasons.pop(workflow_execution_id, None)
            if self._tasks.get(workflow_execution_id) is task:
                self._tasks.pop(workflow_execution_id, None)

    @staticmethod
    def _task_state(task: "asyncio.Task[ExecutionStatus]") -> str:
        if task.cancelled():
            return "cancelled"
        exception = task.exception()
        if exception is not None:
            return "failed"
        result = task.result()
        return result.value if isinstance(result, ExecutionStatus) else "failed"

    @staticmethod
    def _final_status(states: Dict[str, str]) -> ExecutionStatus:
        values = set(states.values())
        if not values or values == {"success"}:
            return ExecutionStatus.SUCCESS
        if "failed" in values:
            return ExecutionStatus.FAILED
        if "cancelled" in values:
            return ExecutionStatus.CANCELLED
        return ExecutionStatus.FAILED

    @staticmethod
    def _summary(states: Dict[str, str]) -> str:
        failed = sorted(node for node, state in states.items() if state == "failed")
        cancelled = sorted(node for node, state in states.items() if state == "cancelled")
        skipped = sorted(node for node, state in states.items() if state == "skipped")
        parts = []
        if failed:
            parts.append(f"failed: {', '.join(failed)}")
        if cancelled:
            parts.append(f"cancelled: {', '.join(cancelled)}")
        if skipped:
            parts.append(f"skipped: {', '.join(skipped)}")
        return "; ".join(parts)

    async def _cancel_nodes(
        self,
        node_tasks: Dict["asyncio.Task[ExecutionStatus]", str],
        node_executions: Dict[str, int],
        node_sub_wf_executions: Dict[str, int],
        reason: str,
    ) -> None:
        pending_tasks = [node_task for node_task in node_tasks if not node_task.done()]
        for node_task in pending_tasks:
            node = node_tasks[node_task]
            execution_id = node_executions.get(node)
            if execution_id is not None:
                executor.set_cancel_reason(execution_id, reason)
            sub_wf_id = node_sub_wf_executions.get(node)
            if sub_wf_id is not None:
                self._cancel_reasons[sub_wf_id] = reason
            node_task.cancel()
        if pending_tasks:
            await asyncio.wait(pending_tasks, timeout=20)
        for node, execution_id in node_executions.items():
            executor.ensure_terminal(execution_id, ExecutionStatus.CANCELLED, reason)

    # ---------------------------------------------------------- persistence
    def _start(self, workflow_execution_id: int) -> Optional[Plan]:
        with SessionLocal() as db:
            workflow_execution = db.get(WorkflowExecution, workflow_execution_id)
            if workflow_execution is None or workflow_execution.status.is_terminal:
                return None
            workflow = workflow_execution.workflow
            if workflow is None:
                self._apply_finish(db, workflow_execution, ExecutionStatus.FAILED, "Workflow no longer exists")
                return None
            try:
                definition = WorkflowDefinition.model_validate(workflow.definition or {})
            except PydanticValidationError as exc:
                self._apply_finish(
                    db, workflow_execution, ExecutionStatus.FAILED, f"Invalid workflow definition: {exc}"
                )
                return None
            nodes = [node.id for node in definition.nodes]
            edges = [(edge.source, edge.target) for edge in definition.edges]
            order = topological_sort(nodes, edges)
            upstream = upstream_map(nodes, edges)
            node_jobs = {node.id: node.job_id for node in definition.nodes}
            node_workflows = {node.id: node.workflow_id for node in definition.nodes}

            workflow_execution.status = ExecutionStatus.RUNNING
            workflow_execution.started_at = utcnow()
            db.commit()
            event_manager.broadcast("workflow_execution.updated", serialize_workflow_execution(workflow_execution))
            logger.info(
                "Workflow execution started",
                extra={"workflow_execution_id": workflow_execution_id, "nodes": len(nodes)},
            )
            return order, upstream, node_jobs, node_workflows

    def _create_sub_workflow_execution(self, workflow_id: int, triggered_by: str) -> Optional[int]:
        with SessionLocal() as db:
            workflow = db.get(Workflow, workflow_id)
            if workflow is None:
                return None
            wf_execution = self.create_execution(db, workflow, triggered_by)
            return wf_execution.id

    def _create_node_execution(self, workflow_execution_id: int, node: str, job_id: int) -> Optional[int]:
        with SessionLocal() as db:
            job = db.get(Job, job_id)
            if job is None:
                return None
            execution = executor.create_execution(
                db,
                job,
                TriggerType.WORKFLOW,
                workflow_execution_id=workflow_execution_id,
                node_id=node,
            )
            return execution.id

    def _record_skipped(
        self, workflow_execution_id: int, node: str, job_id: Optional[int], reason: str
    ) -> None:
        if job_id is None:
            return
        try:
            with SessionLocal() as db:
                job_obj = db.get(Job, job_id)
                if job_obj is None:
                    return
                now = utcnow()
                execution = Execution(
                    job_id=job_id,
                    job_name_snapshot=job_obj.name,
                    workflow_execution_id=workflow_execution_id,
                    node_id=node,
                    status=ExecutionStatus.CANCELLED,
                    trigger=TriggerType.WORKFLOW,
                    created_at=now,
                    finished_at=now,
                    stdout="",
                    stderr="",
                    retry_count=0,
                    error_message=reason,
                )
                db.add(execution)
                db.commit()
                db.refresh(execution)
                event_manager.broadcast("execution.created", serialize_execution(execution))
        except Exception:  # noqa: BLE001
            logger.exception("Failed to record skipped node", extra={"node": node})

    def _apply_finish(
        self,
        db: Session,
        workflow_execution: WorkflowExecution,
        status: ExecutionStatus,
        error_message: Optional[str],
    ) -> None:
        workflow_execution.status = status
        workflow_execution.finished_at = utcnow()
        workflow_execution.error_message = error_message
        db.commit()
        event_manager.broadcast("workflow_execution.updated", serialize_workflow_execution(workflow_execution))
        logger.info(
            "Workflow execution finished",
            extra={"workflow_execution_id": workflow_execution.id, "status": status.value},
        )

    def _finish(self, workflow_execution_id: int, status: ExecutionStatus, error_message: Optional[str]) -> None:
        try:
            with SessionLocal() as db:
                workflow_execution = db.get(WorkflowExecution, workflow_execution_id)
                if workflow_execution is None:
                    return
                self._apply_finish(db, workflow_execution, status, error_message)
        except Exception:  # noqa: BLE001
            logger.exception(
                "Failed to persist workflow result", extra={"workflow_execution_id": workflow_execution_id}
            )

    def _current_status(self, workflow_execution_id: int) -> ExecutionStatus:
        with SessionLocal() as db:
            workflow_execution = db.get(WorkflowExecution, workflow_execution_id)
            return workflow_execution.status if workflow_execution is not None else ExecutionStatus.FAILED

    # -------------------------------------------------------------- control
    async def cancel(self, workflow_execution_id: int, reason: str = "Cancelled by user") -> None:
        task = self._tasks.get(workflow_execution_id)
        if task is not None and not task.done():
            self._cancel_reasons[workflow_execution_id] = reason
            task.cancel()
            await asyncio.wait({task}, timeout=30)
        # Orphaned (not owned by this process) or never started.
        with SessionLocal() as db:
            workflow_execution = db.get(WorkflowExecution, workflow_execution_id)
            if workflow_execution is None or workflow_execution.status.is_terminal:
                return
            active_ids = [
                execution.id
                for execution in workflow_execution.executions
                if not execution.status.is_terminal
            ]
            self._apply_finish(db, workflow_execution, ExecutionStatus.CANCELLED, reason)
        for execution_id in active_ids:
            await executor.cancel(execution_id, reason)

    async def shutdown(self, timeout: float = 15.0) -> None:
        tasks = []
        for workflow_execution_id, task in list(self._tasks.items()):
            if not task.done():
                self._cancel_reasons[workflow_execution_id] = "Cancelled: server shutting down"
                task.cancel()
                tasks.append(task)
        if tasks:
            await asyncio.wait(tasks, timeout=timeout)

    def recover_orphans(self, db: Session) -> int:
        result = db.execute(
            update(WorkflowExecution)
            .where(WorkflowExecution.status.in_([ExecutionStatus.PENDING, ExecutionStatus.RUNNING]))
            .values(
                status=ExecutionStatus.FAILED,
                finished_at=utcnow(),
                error_message="Interrupted: the server stopped before this workflow finished",
            )
        )
        db.commit()
        count = int(result.rowcount or 0)
        if count:
            logger.warning("Recovered orphaned workflow executions", extra={"count": count})
        return count


workflow_engine = WorkflowEngine()


async def execute_workflow(
    workflow_id: int,
    db: Session,
    triggered_by: str = "manual",
    *,
    wait: bool = False,
) -> WorkflowExecution:
    """Create a workflow execution and run it (in the background unless ``wait``)."""
    workflow = db.get(Workflow, workflow_id)
    if workflow is None:
        raise NotFoundError(f"Workflow {workflow_id} not found")
    workflow_execution = workflow_engine.create_execution(db, workflow, triggered_by)
    if wait:
        await workflow_engine.run(workflow_execution.id)
        db.refresh(workflow_execution)
    else:
        workflow_engine.launch(workflow_execution.id)
    return workflow_execution
