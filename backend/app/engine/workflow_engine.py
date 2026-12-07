"""Workflow (DAG) orchestration with conditional routing.

Execution rules:
  - Each edge has a *condition* (on_success / on_failure / on_completion / on_skipped).
  - A node is READY when every incoming edge's condition is satisfied by the upstream
    node's terminal state AND (for If/Switch) the edge's source_handle matches the
    branch the upstream node emitted.
  - A node is BLOCKED when at least one incoming edge is permanently unsatisfiable
    (upstream is terminal but condition is not met, or wrong handle was emitted).
  - Control-flow nodes (if, switch, fail) run inline — no DB execution record.
  - Regular job/workflow nodes run as async tasks.
"""

import asyncio
import json
import time
from typing import Any, Dict, List, Optional, Tuple

from pydantic import ValidationError as PydanticValidationError
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.api.v1.sse import event_manager
from app.database import SessionLocal
from app.engine.executor import executor, serialize_execution
from app.engine.expression_eval import evaluate, evaluate_bool, ExpressionError
from app.exceptions import NotFoundError
from app.models.execution import Execution, ExecutionStatus, TriggerType
from app.models.job import Job
from app.models.workflow import Workflow, WorkflowExecution
from app.schemas.workflow import WorkflowDefinition, WorkflowExecutionRead, WorkflowEdge, CONTROL_NODE_TYPES
from app.utils.dag import topological_sort
from app.utils.datetime_utils import utcnow
from app.utils.logging import get_logger

logger = get_logger(__name__)

# Module-level in-memory stores
_CACHE: Dict[str, Any] = {}
_CACHE_EXPIRY: Dict[str, float] = {}
_EVENT_BUS: Dict[str, list] = {}      # Phase 12 event bus
_COUNTERS: Dict[str, float] = {}      # Phase 13 counters
_CHECKPOINTS: Dict[str, list] = {}    # Phase 13 checkpoints


def _jsonpath_get(obj: Any, path: str) -> Any:
    """Navigate a nested dict/list using simple dot + bracket notation."""
    import re
    for part in re.split(r'\.|\[|\]', path):
        if not part:
            continue
        if part.isdigit():
            obj = obj[int(part)]
        else:
            obj = obj[part]
    return obj


# States where a node has finished (terminal)
TERMINAL_STATES = {"success", "failed", "cancelled", "skipped"}


def serialize_workflow_execution(workflow_execution: WorkflowExecution) -> Dict[str, Any]:
    return WorkflowExecutionRead.model_validate(workflow_execution).model_dump(mode="json")


# ---------------------------------------------------------------------------
# Edge condition helpers
# ---------------------------------------------------------------------------

def _condition_met(condition: str, state: str) -> bool:
    if condition == "on_success":
        return state == "success"
    if condition == "on_failure":
        return state == "failed"
    if condition == "on_completion":
        return state in {"success", "failed", "cancelled"}
    if condition == "on_skipped":
        return state == "skipped"
    return state == "success"


def _node_ready(
    edges: List[WorkflowEdge],
    states: Dict[str, str],
    node_outputs: Dict[str, str],
) -> bool:
    """True when ALL incoming edges are satisfied and all upstreams are terminal."""
    for edge in edges:
        src_state = states.get(edge.source, "pending")
        if src_state not in TERMINAL_STATES:
            return False
        if not _condition_met(edge.condition, src_state):
            return False
        if edge.source_handle and node_outputs.get(edge.source) != edge.source_handle:
            return False
    return True


def _node_permanently_blocked(
    edges: List[WorkflowEdge],
    states: Dict[str, str],
    node_outputs: Dict[str, str],
) -> bool:
    """True when at least one incoming edge can NEVER be satisfied."""
    for edge in edges:
        src_state = states.get(edge.source, "pending")
        if src_state not in TERMINAL_STATES:
            continue
        if not _condition_met(edge.condition, src_state):
            return True
        if edge.source_handle and node_outputs.get(edge.source) != edge.source_handle:
            return True
    return False


# ---------------------------------------------------------------------------
# Plan type
# ---------------------------------------------------------------------------

Plan = Tuple[
    List[str],                      # topological order
    Dict[str, List[WorkflowEdge]],  # edges_by_target
    Dict[str, Optional[int]],       # node_jobs
    Dict[str, Optional[int]],       # node_workflows
    Dict[str, str],                 # node_types
    Dict[str, Dict[str, Any]],      # node_configs
]


class WorkflowEngine:
    def __init__(self) -> None:
        self._tasks: Dict[int, "asyncio.Task[Any]"] = {}
        self._cancel_reasons: Dict[int, str] = {}
        self._dry_run_executions: set = set()  # execution IDs running in dry-run mode

    @property
    def _dry_run(self) -> bool:
        return False  # instance-level flag; per-execution flag stored in _dry_run_executions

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

        node_tasks:            Dict["asyncio.Task[ExecutionStatus]", str] = {}
        node_executions:       Dict[str, int] = {}
        node_sub_wf_executions: Dict[str, int] = {}
        states:                Dict[str, str] = {}
        node_outputs:          Dict[str, str] = {}  # branch emitted by control nodes
        variables:             Dict[str, Any] = {}  # workflow-scoped runtime variables
        errors:                List[str] = []

        try:
            plan = self._start(workflow_execution_id)
            if plan is None:
                return self._current_status(workflow_execution_id)
            order, edges_by_target, node_jobs, node_workflows, node_types, node_configs = plan
            states = {node: "pending" for node in order}

            while True:
                # ── Drain all ready control-flow nodes synchronously ─────────
                drained = True
                while drained:
                    drained = False
                    for node in order:
                        if states[node] != "pending":
                            continue
                        incoming = edges_by_target.get(node, [])
                        if _node_permanently_blocked(incoming, states, node_outputs):
                            states[node] = "skipped"
                            self._record_skipped(
                                workflow_execution_id, node, node_jobs.get(node),
                                "Skipped: upstream condition not met"
                            )
                            drained = True
                        elif _node_ready(incoming, states, node_outputs):
                            ntype = node_types.get(node, "job")
                            if ntype in CONTROL_NODE_TYPES:
                                await self._run_control_node(
                                    node, ntype, node_configs.get(node, {}),
                                    variables, states, node_outputs, errors,
                                    workflow_execution_id,
                                )
                                drained = True

                # ── Launch async tasks for ready job/workflow nodes ──────────
                for node in order:
                    if states[node] != "pending":
                        continue
                    incoming = edges_by_target.get(node, [])
                    if not _node_ready(incoming, states, node_outputs):
                        continue
                    ntype = node_types.get(node, "job")
                    is_dry = workflow_execution_id in self._dry_run_executions
                    if ntype == "job":
                        job_id = node_jobs.get(node)
                        if job_id is not None:
                            if is_dry:
                                logger.info("DRY RUN: would run job %s", job_id, extra={"node": node})
                                states[node] = "success"
                                self._persist_node_result(workflow_execution_id, node, {"node_type": "job", "status": "success", "dry_run": True, "job_id": job_id})
                            else:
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
                                node_tasks[node_task] = node
                        else:
                            states[node] = "failed"
                            errors.append(f"Node '{node}': no job_id")
                    elif ntype == "workflow":
                        wf_id = node_workflows.get(node)
                        if wf_id is not None:
                            if is_dry:
                                logger.info("DRY RUN: would run workflow %s", wf_id, extra={"node": node})
                                states[node] = "success"
                                self._persist_node_result(workflow_execution_id, node, {"node_type": "workflow", "status": "success", "dry_run": True, "workflow_id": wf_id})
                            else:
                                sub_wf_execution_id = self._create_sub_workflow_execution(
                                    wf_id, f"sub-workflow:{workflow_execution_id}"
                                )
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
                                node_tasks[node_task] = node
                        else:
                            states[node] = "failed"
                            errors.append(f"Node '{node}': no workflow_id")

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
            self._dry_run_executions.discard(workflow_execution_id)
            if self._tasks.get(workflow_execution_id) is task:
                self._tasks.pop(workflow_execution_id, None)

    # -------------------------------------------------------- control nodes
    async def _run_control_node(
        self,
        node: str,
        node_type: str,
        config: Dict[str, Any],
        variables: Dict[str, Any],
        states: Dict[str, str],
        node_outputs: Dict[str, str],
        errors: List[str],
        workflow_execution_id: int,
    ) -> None:
        """Execute a control-flow node, updating states in place."""
        t0 = time.monotonic()
        node_result: Dict[str, Any] = {"node_type": node_type, "status": "success"}

        if node_type == "if":
            condition_expr = config.get("condition", "False")
            try:
                result = evaluate_bool(condition_expr, variables)
                branch = "true" if result else "false"
                node_outputs[node] = branch
                states[node] = "success"
                node_result.update({"branch": branch, "expression": condition_expr})
                logger.info("IF node evaluated", extra={"node": node, "result": result, "workflow_execution_id": workflow_execution_id})
            except ExpressionError as exc:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": str(exc)})
                errors.append(f"Node '{node}' (if): {exc}")

        elif node_type == "switch":
            expr = config.get("expression", "")
            cases: List[Dict[str, Any]] = config.get("cases", [])
            try:
                value = evaluate(expr, variables) if expr else None
                matched_handle = "default"
                for case in cases:
                    case_value = case.get("value")
                    try:
                        if str(value) == str(case_value) or value == case_value:
                            matched_handle = case.get("handle", case.get("id", "default"))
                            break
                    except Exception:
                        pass
                node_outputs[node] = matched_handle
                states[node] = "success"
                node_result.update({"branch": matched_handle, "expression": expr})
                logger.info("SWITCH node evaluated", extra={"node": node, "matched": matched_handle, "workflow_execution_id": workflow_execution_id})
            except ExpressionError as exc:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": str(exc)})
                errors.append(f"Node '{node}' (switch): {exc}")

        elif node_type == "fail":
            error_msg = config.get("error_message", "Workflow explicitly terminated")
            error_code = config.get("error_code", "FAIL")
            states[node] = "failed"
            node_result.update({"status": "failed", "error": f"[{error_code}] {error_msg}"})
            errors.append(f"[{error_code}] {error_msg}")
            logger.info("FAIL node triggered", extra={"node": node, "error_message": error_msg, "workflow_execution_id": workflow_execution_id})

        elif node_type == "foreach":
            items_var = config.get("items_var", "items")
            item_var  = config.get("item_var", "item")
            items = variables.get(items_var, [])
            if not isinstance(items, list):
                items = [items]
            # Set item_var to first item for downstream reference; store all items in result
            if items:
                variables[item_var] = items[0]
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "variables_set": {item_var: variables.get(item_var)}, "item_count": len(items)})

        elif node_type == "until":
            condition_expr = config.get("condition", "False")
            try:
                result = evaluate_bool(condition_expr, variables)
                branch = "exit" if result else "loop"
                node_outputs[node] = branch
                states[node] = "success"
                node_result.update({"branch": branch, "expression": condition_expr})
            except ExpressionError as exc:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": str(exc)})
                errors.append(f"Node '{node}' (until): {exc}")

        elif node_type == "filter":
            input_var  = config.get("input_var", "items")
            output_var = config.get("output_var", "filtered")
            condition_expr = config.get("condition", "True")
            source_list = variables.get(input_var, [])
            if not isinstance(source_list, list):
                source_list = [source_list]
            filtered = []
            for item in source_list:
                try:
                    if evaluate_bool(condition_expr, {**variables, "item": item}):
                        filtered.append(item)
                except ExpressionError:
                    pass
            variables[output_var] = filtered
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "variables_set": {output_var: filtered}, "filtered_count": len(filtered)})

        elif node_type == "conditional_split":
            condition_expr = config.get("condition", "False")
            try:
                result = evaluate_bool(condition_expr, variables)
                branch = "true" if result else "false"
                node_outputs[node] = branch
                states[node] = "success"
                node_result.update({"branch": branch, "expression": condition_expr})
            except ExpressionError as exc:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": str(exc)})
                errors.append(f"Node '{node}' (split): {exc}")

        elif node_type == "derived_column":
            expression = config.get("expression", "None")
            output_var = config.get("output_var", "derived")
            try:
                value = evaluate(expression, variables)
                variables[output_var] = value
                node_outputs[node] = "done"
                states[node] = "success"
                node_result.update({"branch": "done", "variables_set": {output_var: value}})
            except ExpressionError as exc:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": str(exc)})
                errors.append(f"Node '{node}' (derive): {exc}")

        elif node_type == "validate":
            rules: List[Dict[str, Any]] = config.get("rules", [])
            stop_on_first = config.get("stop_on_first_failure", False)
            failed_rules: List[Dict[str, str]] = []
            for rule in rules:
                expr = rule.get("expression", "True")
                msg  = rule.get("message", "Validation failed")
                try:
                    if not evaluate_bool(expr, variables):
                        failed_rules.append({"expression": expr, "message": msg})
                        if stop_on_first:
                            break
                except ExpressionError as exc:
                    failed_rules.append({"expression": expr, "message": f"Error: {exc}"})
                    if stop_on_first:
                        break
            if failed_rules:
                branch = "invalid"
                node_result.update({"branch": "invalid", "failed_rules": failed_rules})
            else:
                branch = "valid"
                node_result.update({"branch": "valid"})
            node_outputs[node] = branch
            states[node] = "success"

        elif node_type == "set_var":
            var_name   = config.get("var_name", "")
            value_expr = config.get("value_expr", "None")
            if var_name:
                try:
                    value = evaluate(value_expr, variables)
                    variables[var_name] = value
                    node_result.update({"branch": "done", "variables_set": {var_name: value}})
                except ExpressionError as exc:
                    node_result.update({"status": "failed", "error": str(exc)})
                    states[node] = "failed"
                    errors.append(f"Node '{node}' (set_var): {exc}")
                    return
            node_outputs[node] = "done"
            states[node] = "success"

        elif node_type == "get_var":
            var_name = config.get("var_name", "")
            value = variables.get(var_name)
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "value": value})

        # ── Phase 6: Parallel Fork / Join ────────────────────────────────────

        elif node_type == "fork":
            branches = config.get("branches", [{"id": "b1", "label": "Branch A"}, {"id": "b2", "label": "Branch B"}])
            branch_ids = [b["id"] for b in branches]
            # Encode all active branches as JSON — edge routing checks source_handle
            node_outputs[node] = json.dumps(branch_ids)
            states[node] = "success"
            node_result.update({"branches": branch_ids, "branch": branch_ids[0] if branch_ids else "done"})
            logger.info("FORK node activated", extra={"node": node, "branches": branch_ids, "workflow_execution_id": workflow_execution_id})

        elif node_type == "join":
            required = config.get("required_branches", [])
            join_mode = config.get("join_mode", "all")  # "all" or "any"
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "joined_branches": required, "join_mode": join_mode})
            logger.info("JOIN node completed", extra={"node": node, "workflow_execution_id": workflow_execution_id})

        # ── Phase 7: Delay / Webhook / Notify ────────────────────────────────

        elif node_type == "delay":
            duration = int(config.get("duration_seconds", 1))
            await asyncio.sleep(duration)
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "waited_seconds": duration})
            logger.info("DELAY node completed", extra={"node": node, "duration": duration, "workflow_execution_id": workflow_execution_id})

        elif node_type == "webhook":
            import httpx  # local import — optional dep
            url = config.get("url", "")
            method = config.get("method", "POST").upper()
            headers = config.get("headers", {})
            body_expr = config.get("body_expr", "")
            response_var = config.get("response_var", "")
            if not url:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": "No URL configured"})
                errors.append(f"Node '{node}' (webhook): no URL")
            else:
                try:
                    body = evaluate(body_expr, variables) if body_expr else None
                    async with httpx.AsyncClient(timeout=30) as client:
                        resp = await client.request(method, url, headers=headers,
                                                    json=body if isinstance(body, (dict, list)) else None,
                                                    content=str(body).encode() if body is not None and not isinstance(body, (dict, list)) else None)
                    status_code = resp.status_code
                    response_data: Any = None
                    try:
                        response_data = resp.json()
                    except Exception:
                        response_data = resp.text
                    if response_var:
                        variables[response_var] = response_data
                    if 200 <= status_code < 300:
                        node_outputs[node] = "success"
                        states[node] = "success"
                        node_result.update({"branch": "success", "status_code": status_code,
                                            "variables_set": {response_var: response_data} if response_var else {}})
                    else:
                        node_outputs[node] = "error"
                        states[node] = "success"  # node ran, but emits error branch
                        node_result.update({"branch": "error", "status_code": status_code})
                    logger.info("WEBHOOK node completed", extra={"node": node, "status_code": status_code, "workflow_execution_id": workflow_execution_id})
                except ExpressionError as exc:
                    states[node] = "failed"
                    node_result.update({"status": "failed", "error": f"Body expression error: {exc}"})
                    errors.append(f"Node '{node}' (webhook): {exc}")
                except Exception as exc:  # noqa: BLE001
                    node_outputs[node] = "error"
                    states[node] = "success"
                    node_result.update({"branch": "error", "error": str(exc)})

        elif node_type == "notify":
            message_expr = config.get("message_expr", "")
            channel = config.get("channel", "log")
            webhook_url = config.get("webhook_url", "")
            try:
                message = str(evaluate(message_expr, variables)) if message_expr else "Workflow notification"
            except ExpressionError:
                message = message_expr
            logger.info("NOTIFY: %s", message, extra={"node": node, "channel": channel, "workflow_execution_id": workflow_execution_id})
            if channel == "webhook" and webhook_url:
                try:
                    import httpx
                    async with httpx.AsyncClient(timeout=10) as client:
                        await client.post(webhook_url, json={"message": message, "node": node, "workflow_execution_id": workflow_execution_id})
                except Exception:  # noqa: BLE001
                    pass  # notification failures are non-fatal
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "message": message, "channel": channel})

        # ── Phase 8: TryCatch / RetryWrapper ─────────────────────────────────

        elif node_type == "try_catch":
            # Emits "try" immediately — catch/done are resolved by a second pass once watch_nodes complete
            # Simplified: emit "try" to start the try branch; catch/done determined when watch nodes are done
            watch_nodes: List[str] = config.get("watch_nodes", [])
            catch_var = config.get("catch_var", "")
            # Check if any watched nodes have already failed (in case this is called after they complete)
            failed_watches = [n for n in watch_nodes if states.get(n) == "failed"]
            if failed_watches and catch_var:
                variables[catch_var] = f"Nodes failed: {', '.join(failed_watches)}"
            # Determine which branch to emit
            if any(states.get(n) == "failed" for n in watch_nodes):
                branch = "catch"
            elif all(states.get(n) in TERMINAL_STATES for n in watch_nodes) and watch_nodes:
                branch = "done"
            else:
                branch = "try"  # watch_nodes not yet done — start the try branch
            node_outputs[node] = branch
            states[node] = "success"
            node_result.update({"branch": branch, "watch_nodes": watch_nodes,
                                 "variables_set": {catch_var: variables.get(catch_var)} if catch_var else {}})
            logger.info("TRY_CATCH node branched", extra={"node": node, "branch": branch, "workflow_execution_id": workflow_execution_id})

        elif node_type == "retry_wrapper":
            watch_node = config.get("watch_node", "")
            max_retries = int(config.get("max_retries", 3))
            retry_delay = int(config.get("retry_delay", 5))
            watch_state = states.get(watch_node, "pending")
            if watch_state == "success":
                node_outputs[node] = "done"
                states[node] = "success"
                node_result.update({"branch": "done", "watch_node": watch_node, "attempts": 1})
            elif watch_state == "failed":
                # Check how many retries have been attempted via node_results
                try:
                    with SessionLocal() as db:
                        wf_exec = db.get(WorkflowExecution, workflow_execution_id)
                        existing_text = wf_exec.node_results if wf_exec else None
                        existing: Dict[str, Any] = json.loads(existing_text) if existing_text else {}
                        prev_result = existing.get(node, {})
                except Exception:  # noqa: BLE001
                    prev_result = {}
                attempts = prev_result.get("attempts", 0) + 1
                if attempts < max_retries:
                    # Reset the watch_node to pending so it reruns
                    if watch_node in states:
                        states[watch_node] = "pending"
                    if retry_delay > 0:
                        await asyncio.sleep(retry_delay)
                    node_outputs[node] = "retry"
                    states[node] = "pending"  # re-evaluate this node next iteration
                    node_result.update({"branch": "retry", "attempts": attempts, "watch_node": watch_node})
                else:
                    node_outputs[node] = "exceeded"
                    states[node] = "success"
                    node_result.update({"branch": "exceeded", "attempts": attempts, "watch_node": watch_node})
            else:
                node_outputs[node] = "done"
                states[node] = "success"
                node_result.update({"branch": "done", "watch_node": watch_node, "attempts": 0})
            logger.info("RETRY_WRAPPER node evaluated", extra={"node": node, "branch": node_outputs.get(node), "workflow_execution_id": workflow_execution_id})

        # ── Phase 9: Human Gate / Merge / Timer ─────────────────────────────────

        elif node_type == "approve":
            approvers: List[str] = config.get("approvers", [])
            auto_approve = config.get("auto_approve_on_timeout", False)
            approval_key = f"_approval_{node}"
            decision_raw = variables.get(approval_key)
            if decision_raw == "approved":
                decision = "approved"
            elif decision_raw == "rejected":
                decision = "rejected"
            elif auto_approve:
                decision = "approved"
            else:
                decision = "rejected"
            node_outputs[node] = decision
            states[node] = "success"
            node_result.update({"branch": decision, "decision": decision,
                                 "approver": variables.get(f"_approver_{node}"),
                                 "approvers": approvers})
            logger.info("APPROVE node evaluated", extra={"node": node, "decision": decision, "workflow_execution_id": workflow_execution_id})

        elif node_type == "merge":
            source_vars: List[str] = config.get("source_vars", [])
            output_var = config.get("output_var", "merged")
            collected = [variables.get(v) for v in source_vars]
            variables[output_var] = collected
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "variables_set": {output_var: collected}, "source_count": len(source_vars)})
            logger.info("MERGE node collected", extra={"node": node, "count": len(collected), "workflow_execution_id": workflow_execution_id})

        elif node_type == "timer":
            poll_interval = min(int(config.get("poll_interval", 1)), 5)
            await asyncio.sleep(poll_interval)
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "waited": True, "poll_interval": poll_interval})
            logger.info("TIMER node completed", extra={"node": node, "workflow_execution_id": workflow_execution_id})

        # ── Phase 10: Data Transformation ────────────────────────────────────────

        elif node_type == "jsonpath":
            input_var = config.get("input_var", "")
            path = config.get("path", "")
            output_var = config.get("output_var", "result")
            try:
                obj = variables.get(input_var)
                value = _jsonpath_get(obj, path) if path else obj
                variables[output_var] = value
                node_outputs[node] = "done"
                states[node] = "success"
                node_result.update({"branch": "done", "variables_set": {output_var: value}})
            except Exception as exc:  # noqa: BLE001
                states[node] = "failed"
                node_result.update({"status": "failed", "error": str(exc)})
                errors.append(f"Node '{node}' (jsonpath): {exc}")

        elif node_type == "template":
            import re as _re
            template_expr = config.get("template_expr", "")
            output_var = config.get("output_var", "rendered")
            _vars_snap = variables
            def _replace(m: Any) -> str:
                vname = m.group(1)
                return str(_vars_snap.get(vname, ""))
            result_str = _re.sub(r'\{(\w+)\}', _replace, template_expr)
            variables[output_var] = result_str
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "variables_set": {output_var: result_str}})
            logger.info("TEMPLATE node rendered", extra={"node": node, "workflow_execution_id": workflow_execution_id})

        elif node_type == "map_transform":
            input_var = config.get("input_var", "items")
            item_expr = config.get("item_expr", "item")
            output_var = config.get("output_var", "mapped")
            source_list = variables.get(input_var, [])
            if not isinstance(source_list, list):
                source_list = [source_list]
            mapped = []
            for _item in source_list:
                try:
                    mapped.append(evaluate(item_expr, {**variables, "item": _item}))
                except ExpressionError:
                    mapped.append(_item)
            variables[output_var] = mapped
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "variables_set": {output_var: mapped}})

        elif node_type == "reduce_transform":
            input_var = config.get("input_var", "items")
            accumulator_expr = config.get("accumulator_expr", "acc")
            initial_value = config.get("initial_value", 0)
            output_var = config.get("output_var", "result")
            source_list = variables.get(input_var, [])
            if not isinstance(source_list, list):
                source_list = [source_list]
            acc: Any = initial_value
            for _item in source_list:
                try:
                    acc = evaluate(accumulator_expr, {**variables, "acc": acc, "item": _item})
                except ExpressionError:
                    pass
            variables[output_var] = acc
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "variables_set": {output_var: acc}})

        # ── Phase 11: Integration ─────────────────────────────────────────────────

        elif node_type == "db_query":
            output_var = config.get("output_var", "query_result")
            mode = config.get("mode", "fetchall")
            mock_result: Dict[str, Any] = {"rows": [], "rowcount": 0, "mock": True, "mode": mode}
            variables[output_var] = mock_result
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "variables_set": {output_var: mock_result}})
            logger.info("DB_QUERY node (mock) executed", extra={"node": node, "mode": mode, "workflow_execution_id": workflow_execution_id})

        elif node_type == "file_op":
            operation = config.get("operation", "read")
            output_var = config.get("output_var", "")
            encoding = config.get("encoding", "utf-8")
            try:
                path_expr = config.get("path_expr", "")
                file_path_val = str(evaluate(path_expr, variables)) if path_expr else ""
                if operation == "exists":
                    import os as _os
                    result_val: Any = _os.path.exists(file_path_val)
                elif operation == "read":
                    loop = asyncio.get_running_loop()
                    _fp, _enc = file_path_val, encoding
                    result_val = await loop.run_in_executor(
                        None, lambda fp=_fp, enc=_enc: open(fp, encoding=enc).read()
                    )
                elif operation in ("write", "append"):
                    content_expr = config.get("content_expr", "")
                    content_val = str(evaluate(content_expr, variables)) if content_expr else ""
                    mode_flag = "a" if operation == "append" else "w"
                    loop = asyncio.get_running_loop()
                    _fp, _mf, _cv, _enc = file_path_val, mode_flag, content_val, encoding
                    await loop.run_in_executor(
                        None, lambda fp=_fp, mf=_mf, cv=_cv, enc=_enc: open(fp, mf, encoding=enc).write(cv)
                    )
                    result_val = True
                else:
                    result_val = None
                if output_var:
                    variables[output_var] = result_val
                node_outputs[node] = "done"
                states[node] = "success"
                node_result.update({"branch": "done", "operation": operation,
                                     "variables_set": {output_var: result_val} if output_var else {}})
            except ExpressionError as exc:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": str(exc)})
                errors.append(f"Node '{node}' (file_op): {exc}")
            except Exception as exc:  # noqa: BLE001
                node_outputs[node] = "error"
                states[node] = "success"
                node_result.update({"branch": "error", "error": str(exc)})

        elif node_type == "cache_op":
            operation = config.get("operation", "get")
            output_var = config.get("output_var", "")
            try:
                key_expr = config.get("key_expr", "")
                cache_key = str(evaluate(key_expr, variables)) if key_expr else ""
                if operation == "get":
                    expiry = _CACHE_EXPIRY.get(cache_key)
                    if expiry is not None and time.time() > expiry:
                        del _CACHE[cache_key]
                        del _CACHE_EXPIRY[cache_key]
                        cache_val: Any = None
                        branch = "miss"
                    elif cache_key in _CACHE:
                        cache_val = _CACHE[cache_key]
                        branch = "hit"
                    else:
                        cache_val = None
                        branch = "miss"
                    if output_var:
                        variables[output_var] = cache_val
                    node_outputs[node] = branch
                    states[node] = "success"
                    node_result.update({"branch": branch, "variables_set": {output_var: cache_val} if output_var else {}})
                elif operation == "set":
                    value_expr = config.get("value_expr", "None")
                    ttl = int(config.get("ttl", 300))
                    set_val = evaluate(value_expr, variables) if value_expr else None
                    _CACHE[cache_key] = set_val
                    _CACHE_EXPIRY[cache_key] = time.time() + ttl
                    node_outputs[node] = "done"
                    states[node] = "success"
                    node_result.update({"branch": "done", "key": cache_key, "ttl": ttl})
                elif operation == "delete":
                    _CACHE.pop(cache_key, None)
                    _CACHE_EXPIRY.pop(cache_key, None)
                    node_outputs[node] = "done"
                    states[node] = "success"
                    node_result.update({"branch": "done", "key": cache_key})
                else:
                    node_outputs[node] = "done"
                    states[node] = "success"
            except ExpressionError as exc:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": str(exc)})
                errors.append(f"Node '{node}' (cache_op): {exc}")

        # ── Phase 12: Sub-workflow / Events ──────────────────────────────────────

        elif node_type == "subflow":
            sub_wf_id = config.get("workflow_id")
            input_vars: Dict[str, str] = config.get("input_vars", {})
            output_var = config.get("output_var", "")
            if not sub_wf_id:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": "No workflow_id configured"})
                errors.append(f"Node '{node}' (subflow): no workflow_id")
            else:
                try:
                    child_vars = {child_k: variables.get(local_k) for local_k, child_k in input_vars.items()}
                    child_exec_id = self._create_sub_workflow_execution(int(sub_wf_id), f"subflow:{workflow_execution_id}:{node}")
                    if child_exec_id is None:
                        states[node] = "failed"
                        node_result.update({"status": "failed", "error": f"Workflow {sub_wf_id} not found"})
                        errors.append(f"Node '{node}' (subflow): workflow {sub_wf_id} not found")
                    else:
                        child_status = await self.run(child_exec_id)
                        if output_var:
                            variables[output_var] = {"child_execution_id": child_exec_id, "status": child_status.value}
                        branch = "done" if child_status.value == "success" else "error"
                        node_outputs[node] = branch
                        states[node] = "success"
                        node_result.update({"branch": branch, "child_execution_id": child_exec_id, "child_status": child_status.value})
                        logger.info("SUBFLOW node completed", extra={"node": node, "child_exec_id": child_exec_id, "workflow_execution_id": workflow_execution_id})
                except Exception as exc:  # noqa: BLE001
                    states[node] = "failed"
                    node_result.update({"status": "failed", "error": str(exc)})
                    errors.append(f"Node '{node}' (subflow): {exc}")

        elif node_type == "emit_event":
            event_name_expr = config.get("event_name_expr", "")
            payload_expr    = config.get("payload_expr", "")
            try:
                event_name = str(evaluate(event_name_expr, variables)) if event_name_expr else "default"
                payload    = evaluate(payload_expr, variables) if payload_expr else {}
                _EVENT_BUS.setdefault(event_name, []).append({
                    "payload": payload,
                    "timestamp": time.time(),
                    "execution_id": workflow_execution_id,
                })
                node_outputs[node] = "done"
                states[node] = "success"
                node_result.update({"branch": "done", "event_name": event_name})
                logger.info("EMIT_EVENT node fired", extra={"node": node, "event_name": event_name, "workflow_execution_id": workflow_execution_id})
            except ExpressionError as exc:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": str(exc)})
                errors.append(f"Node '{node}' (emit_event): {exc}")

        elif node_type == "wait_event":
            event_name_expr  = config.get("event_name_expr", "")
            timeout_seconds  = int(config.get("timeout_seconds", 30))
            output_var       = config.get("output_var", "")
            try:
                event_name = str(evaluate(event_name_expr, variables)) if event_name_expr else "default"
                deadline   = time.time() + timeout_seconds
                received_event = None
                while time.time() < deadline:
                    queue = _EVENT_BUS.get(event_name, [])
                    if queue:
                        received_event = queue.pop(0)
                        break
                    await asyncio.sleep(0.5)
                if received_event is not None:
                    if output_var:
                        variables[output_var] = received_event.get("payload")
                    node_outputs[node] = "received"
                    states[node] = "success"
                    node_result.update({"branch": "received", "event_name": event_name,
                                        "variables_set": {output_var: received_event.get("payload")} if output_var else {}})
                    logger.info("WAIT_EVENT received", extra={"node": node, "event_name": event_name, "workflow_execution_id": workflow_execution_id})
                else:
                    node_outputs[node] = "timeout"
                    states[node] = "success"
                    node_result.update({"branch": "timeout", "event_name": event_name})
                    logger.warning("WAIT_EVENT timed out", extra={"node": node, "event_name": event_name, "workflow_execution_id": workflow_execution_id})
            except ExpressionError as exc:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": str(exc)})
                errors.append(f"Node '{node}' (wait_event): {exc}")

        # ── Phase 13: Metrics / Audit ─────────────────────────────────────────────

        elif node_type == "counter":
            counter_name_expr = config.get("counter_name_expr", "default_counter")
            increment_expr    = config.get("increment_expr", "1")
            output_var        = config.get("output_var", "")
            try:
                counter_name = str(evaluate(counter_name_expr, variables)) if counter_name_expr else "default_counter"
                increment    = float(evaluate(increment_expr, variables)) if increment_expr else 1.0
                _COUNTERS[counter_name] = _COUNTERS.get(counter_name, 0.0) + increment
                if output_var:
                    variables[output_var] = _COUNTERS[counter_name]
                node_outputs[node] = "done"
                states[node] = "success"
                node_result.update({"branch": "done", "counter_name": counter_name, "value": _COUNTERS[counter_name],
                                     "variables_set": {output_var: _COUNTERS[counter_name]} if output_var else {}})
            except ExpressionError as exc:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": str(exc)})
                errors.append(f"Node '{node}' (counter): {exc}")

        elif node_type == "checkpoint":
            label_expr    = config.get("label_expr", "checkpoint")
            data_vars_cfg = config.get("data_vars", [])
            checkpoint_id = config.get("checkpoint_id", node)
            if isinstance(data_vars_cfg, str):
                data_vars_list = [v.strip() for v in data_vars_cfg.split(",") if v.strip()]
            else:
                data_vars_list = list(data_vars_cfg)
            try:
                label_val = str(evaluate(label_expr, variables)) if label_expr else "checkpoint"
            except ExpressionError:
                label_val = label_expr
            snapshot = {v: variables.get(v) for v in data_vars_list}
            checkpoint_entry = {"label": label_val, "snapshot": snapshot, "timestamp": time.time(), "checkpoint_id": checkpoint_id}
            _CHECKPOINTS.setdefault(checkpoint_id, []).append(checkpoint_entry)
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "label": label_val, "snapshot": snapshot, "checkpoints": _CHECKPOINTS.get(checkpoint_id, [])})
            logger.info("CHECKPOINT saved", extra={"node": node, "label": label_val, "workflow_execution_id": workflow_execution_id})

        elif node_type == "audit_log":
            message_expr  = config.get("message_expr", "")
            level         = config.get("level", "info").lower()
            include_vars_cfg = config.get("include_vars", [])
            if isinstance(include_vars_cfg, str):
                include_vars_list = [v.strip() for v in include_vars_cfg.split(",") if v.strip()]
            else:
                include_vars_list = list(include_vars_cfg)
            try:
                message = str(evaluate(message_expr, variables)) if message_expr else "Audit log entry"
            except ExpressionError:
                message = message_expr
            var_snapshot = {v: variables.get(v) for v in include_vars_list}
            audit_entry = {"timestamp": time.time(), "level": level, "message": message, "variables": var_snapshot}
            if level == "warning":
                logger.warning("AUDIT: %s", message, extra={"node": node, "workflow_execution_id": workflow_execution_id})
            elif level == "error":
                logger.error("AUDIT: %s", message, extra={"node": node, "workflow_execution_id": workflow_execution_id})
            else:
                logger.info("AUDIT: %s", message, extra={"node": node, "workflow_execution_id": workflow_execution_id})
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "audit_entry": audit_entry})

        # ── Phase 14: AI / LLM ───────────────────────────────────────────────────

        elif node_type == "llm_call":
            import os as _os
            import httpx as _httpx
            model       = config.get("model", "claude-haiku-5-5")
            prompt_var  = config.get("prompt_var", "")
            system_expr = config.get("system_expr", '"You are a helpful assistant."')
            max_tokens  = int(config.get("max_tokens", 1024))
            output_var  = config.get("output_var", "llm_response")
            api_key_var = config.get("api_key_var", "")
            api_key = (variables.get(api_key_var, "") if api_key_var else "") or _os.environ.get("ANTHROPIC_API_KEY", "")
            if not api_key:
                states[node] = "failed"
                node_result.update({"status": "failed", "error": "No API key — set ANTHROPIC_API_KEY or use api_key_var"})
                errors.append(f"Node '{node}' (llm_call): no API key")
            else:
                try:
                    system_text = str(evaluate(system_expr, variables)) if system_expr else "You are a helpful assistant."
                    prompt_text = str(variables.get(prompt_var, "")) if prompt_var else ""
                    async with _httpx.AsyncClient(timeout=60.0) as client:
                        resp = await client.post(
                            "https://api.anthropic.com/v1/messages",
                            headers={"x-api-key": api_key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
                            json={"model": model, "max_tokens": max_tokens,
                                  "system": system_text,
                                  "messages": [{"role": "user", "content": prompt_text}]},
                        )
                    if resp.status_code == 200:
                        resp_json = resp.json()
                        llm_text = resp_json["content"][0]["text"]
                        variables[output_var] = llm_text
                        node_outputs[node] = "done"
                        states[node] = "success"
                        node_result.update({"branch": "done", "tokens_used": resp_json.get("usage", {}),
                                             "variables_set": {output_var: llm_text}})
                        logger.info("LLM_CALL succeeded", extra={"node": node, "model": model, "workflow_execution_id": workflow_execution_id})
                    else:
                        node_outputs[node] = "error"
                        states[node] = "success"
                        node_result.update({"branch": "error", "http_status": resp.status_code, "response": resp.text[:500]})
                        logger.warning("LLM_CALL failed", extra={"node": node, "status": resp.status_code, "workflow_execution_id": workflow_execution_id})
                except ExpressionError as exc:
                    states[node] = "failed"
                    node_result.update({"status": "failed", "error": str(exc)})
                    errors.append(f"Node '{node}' (llm_call): {exc}")
                except Exception as exc:  # noqa: BLE001
                    node_outputs[node] = "error"
                    states[node] = "success"
                    node_result.update({"branch": "error", "error": str(exc)})

        elif node_type == "prompt_template":
            import re as _re2
            template_expr = config.get("template_expr", "")
            output_var    = config.get("output_var", "prompt")
            trim          = bool(config.get("trim", True))
            _snap = variables
            def _repl(m: Any) -> str:
                return str(_snap.get(m.group(1), ""))
            rendered = _re2.sub(r'\{(\w+)\}', _repl, template_expr)
            if trim:
                rendered = rendered.strip()
            variables[output_var] = rendered
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "variables_set": {output_var: rendered}})

        elif node_type == "classifier":
            input_var     = config.get("input_var", "")
            classes: List[Dict[str, Any]] = config.get("classes", [])
            output_var    = config.get("output_var", "class")
            default_class = config.get("default_class", "default")
            input_val     = variables.get(input_var)
            matched_class = default_class
            for cls in classes:
                condition_expr = cls.get("condition_expr", "False")
                try:
                    if evaluate_bool(condition_expr, {**variables, "input": input_val}):
                        matched_class = cls.get("label", default_class)
                        break
                except ExpressionError:
                    pass
            variables[output_var] = matched_class
            node_outputs[node] = matched_class
            states[node] = "success"
            node_result.update({"branch": matched_class, "matched_class": matched_class,
                                 "variables_set": {output_var: matched_class}})
            logger.info("CLASSIFIER node matched", extra={"node": node, "matched": matched_class, "workflow_execution_id": workflow_execution_id})

        # ── Phase 15: Canvas nodes (group / sticky / breakpoint) ────────────

        elif node_type == "group":
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done", "label": config.get("label", "")})

        elif node_type == "sticky":
            node_outputs[node] = "done"
            states[node] = "success"
            node_result.update({"branch": "done"})

        elif node_type == "breakpoint":
            condition_expr = config.get("condition_expr", "")
            if variables.get("_debug_mode"):
                if not condition_expr or evaluate_bool(condition_expr, variables):
                    variables["_breakpoint_hit"] = node
                    logger.info("BREAKPOINT hit", extra={"node": node, "workflow_execution_id": workflow_execution_id})
            node_outputs[node] = "continue"
            states[node] = "success"
            node_result.update({"branch": "continue", "label": config.get("label", node)})

        node_result["duration_ms"] = round((time.monotonic() - t0) * 1000, 2)
        # Tag dry-run results
        if getattr(self, '_dry_run', False):
            node_result["dry_run"] = True
        self._persist_node_result(workflow_execution_id, node, node_result)

    # -------------------------------------------------------- task helpers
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
        if not values or values <= {"success", "skipped"}:
            return ExecutionStatus.SUCCESS
        if "failed" in values:
            return ExecutionStatus.FAILED
        if "cancelled" in values:
            return ExecutionStatus.CANCELLED
        return ExecutionStatus.FAILED

    @staticmethod
    def _summary(states: Dict[str, str]) -> str:
        failed   = sorted(n for n, s in states.items() if s == "failed")
        cancelled = sorted(n for n, s in states.items() if s == "cancelled")
        skipped  = sorted(n for n, s in states.items() if s == "skipped")
        parts = []
        if failed:   parts.append(f"failed: {', '.join(failed)}")
        if cancelled: parts.append(f"cancelled: {', '.join(cancelled)}")
        if skipped:  parts.append(f"skipped: {', '.join(skipped)}")
        return "; ".join(parts)

    async def _cancel_nodes(
        self,
        node_tasks: Dict["asyncio.Task[ExecutionStatus]", str],
        node_executions: Dict[str, int],
        node_sub_wf_executions: Dict[str, int],
        reason: str,
    ) -> None:
        pending_tasks = [t for t in node_tasks if not t.done()]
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
                self._apply_finish(db, workflow_execution, ExecutionStatus.FAILED, f"Invalid workflow definition: {exc}")
                return None

            nodes = [node.id for node in definition.nodes]
            edges = [(edge.source, edge.target) for edge in definition.edges]
            order = topological_sort(nodes, edges)

            # Build edges_by_target: each target node → list of incoming WorkflowEdge objects
            edges_by_target: Dict[str, List[WorkflowEdge]] = {n: [] for n in nodes}
            for edge in definition.edges:
                if edge.target in edges_by_target:
                    edges_by_target[edge.target].append(edge)

            node_jobs      = {node.id: node.job_id      for node in definition.nodes}
            node_workflows = {node.id: node.workflow_id  for node in definition.nodes}
            node_types     = {node.id: (node.node_type or "job") for node in definition.nodes}
            node_configs   = {node.id: (node.config or {})       for node in definition.nodes}

            workflow_execution.status = ExecutionStatus.RUNNING
            workflow_execution.started_at = utcnow()
            db.commit()
            event_manager.broadcast("workflow_execution.updated", serialize_workflow_execution(workflow_execution))
            logger.info(
                "Workflow execution started",
                extra={"workflow_execution_id": workflow_execution_id, "nodes": len(nodes)},
            )
            return order, edges_by_target, node_jobs, node_workflows, node_types, node_configs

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
                db, job, TriggerType.WORKFLOW,
                workflow_execution_id=workflow_execution_id, node_id=node,
            )
            return execution.id

    def _record_skipped(self, workflow_execution_id: int, node: str, job_id: Optional[int], reason: str) -> None:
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

    def _persist_node_result(self, workflow_execution_id: int, node: str, result: Dict[str, Any]) -> None:
        try:
            with SessionLocal() as db:
                wf_exec = db.get(WorkflowExecution, workflow_execution_id)
                if wf_exec is None:
                    return
                # node_results stored as JSON text; deserialize, update, re-serialize
                existing_text = wf_exec.node_results
                existing: Dict[str, Any] = json.loads(existing_text) if existing_text else {}
                existing[node] = result
                wf_exec.node_results = json.dumps(existing)
                db.commit()
        except Exception:  # noqa: BLE001
            logger.exception("Failed to persist node result", extra={"node": node})

    def _apply_finish(self, db: Session, workflow_execution: WorkflowExecution, status: ExecutionStatus, error_message: Optional[str]) -> None:
        workflow_execution.status = status
        workflow_execution.finished_at = utcnow()
        workflow_execution.error_message = error_message
        db.commit()
        event_manager.broadcast("workflow_execution.updated", serialize_workflow_execution(workflow_execution))
        logger.info("Workflow execution finished", extra={"workflow_execution_id": workflow_execution.id, "status": status.value})

    def _finish(self, workflow_execution_id: int, status: ExecutionStatus, error_message: Optional[str]) -> None:
        try:
            with SessionLocal() as db:
                workflow_execution = db.get(WorkflowExecution, workflow_execution_id)
                if workflow_execution is None:
                    return
                self._apply_finish(db, workflow_execution, status, error_message)
        except Exception:  # noqa: BLE001
            logger.exception("Failed to persist workflow result", extra={"workflow_execution_id": workflow_execution_id})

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
        with SessionLocal() as db:
            workflow_execution = db.get(WorkflowExecution, workflow_execution_id)
            if workflow_execution is None or workflow_execution.status.is_terminal:
                return
            active_ids = [e.id for e in workflow_execution.executions if not e.status.is_terminal]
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
    dry_run: bool = False,
    initial_variables: Optional[Dict[str, Any]] = None,
) -> WorkflowExecution:
    """Create a workflow execution and run it (in the background unless ``wait``)."""
    workflow = db.get(Workflow, workflow_id)
    if workflow is None:
        raise NotFoundError(f"Workflow {workflow_id} not found")
    workflow_execution = workflow_engine.create_execution(db, workflow, triggered_by)
    if dry_run:
        workflow_execution.dry_run = True
        db.commit()
        workflow_engine._dry_run_executions.add(workflow_execution.id)
    if initial_variables:
        # Store initial variables in node_results so the engine can read them
        workflow_execution.node_results = json.dumps({"_initial_variables": initial_variables})
        db.commit()
    if wait:
        await workflow_engine.run(workflow_execution.id)
        db.refresh(workflow_execution)
    else:
        workflow_engine.launch(workflow_execution.id)
    return workflow_execution
