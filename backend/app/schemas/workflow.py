"""Workflow schemas, including the DAG definition format."""

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from app.models.execution import ExecutionStatus
from app.schemas.common import ORMModel, UTCDateTime, blank_to_none
from app.schemas.execution import ExecutionRead
from app.utils.dag import topological_sort, validate_dag

# Node types that do not require a job_id or workflow_id
CONTROL_NODE_TYPES = {
    "if", "switch", "fail",
    "foreach", "until",
    "filter", "conditional_split", "derived_column", "validate",
    "set_var", "get_var",
    # Phase 6 — parallel
    "fork", "join",
    # Phase 7 — integration
    "delay", "webhook", "notify",
    # Phase 8 — error handling
    "try_catch", "retry_wrapper",
    # Phase 9 — human gate / merge / timer
    "approve", "merge", "timer",
    # Phase 10 — data transformation
    "jsonpath", "template", "map_transform", "reduce_transform",
    # Phase 11 — integration
    "db_query", "file_op", "cache_op",
    # Phase 12 — sub-workflow / events
    "subflow", "emit_event", "wait_event",
    # Phase 13 — metrics / audit
    "counter", "checkpoint", "audit_log",
    # Phase 14 — AI / LLM
    "llm_call", "prompt_template", "classifier",
    # Phase 15 — canvas enhancements
    "group", "sticky", "breakpoint",
}

EdgeCondition = Literal["on_success", "on_failure", "on_completion", "on_skipped"]


class NodePosition(BaseModel):
    x: float = 0.0
    y: float = 0.0


class WorkflowNode(BaseModel):
    id: str = Field(..., min_length=1, max_length=100)
    job_id: Optional[int] = Field(None, ge=1)
    job_name: Optional[str] = Field(None, max_length=255)
    workflow_id: Optional[int] = Field(None, ge=1)
    workflow_name: Optional[str] = Field(None, max_length=255)
    node_type: Optional[str] = Field(None, max_length=32)
    label: Optional[str] = Field(None, max_length=255)
    position: NodePosition = Field(default_factory=NodePosition)
    # Per-node configuration for control-flow nodes
    config: Dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def _check_target(self) -> "WorkflowNode":
        has_job = self.job_id is not None
        has_wf  = self.workflow_id is not None
        is_control = self.node_type in CONTROL_NODE_TYPES
        if not has_job and not has_wf and not is_control:
            raise ValueError("Each node must have either 'job_id' or 'workflow_id'")
        if has_job and has_wf:
            raise ValueError("A node cannot have both 'job_id' and 'workflow_id'")
        if self.node_type is None:
            self.node_type = "workflow" if has_wf else "job"
        return self


class WorkflowEdge(BaseModel):
    id: Optional[str] = Field(None, max_length=250)
    source: str = Field(..., min_length=1, max_length=100)
    target: str = Field(..., min_length=1, max_length=100)
    # Which output handle on the source node this edge comes from (for If/Switch nodes)
    source_handle: Optional[str] = Field(None, max_length=100)
    # Execution condition: when should this edge allow the target to run?
    condition: EdgeCondition = "on_success"


class WorkflowDefinition(BaseModel):
    """DAG of job nodes. An edge ``source -> target`` means *target runs after source succeeds*."""

    nodes: List[WorkflowNode] = Field(default_factory=list)
    edges: List[WorkflowEdge] = Field(default_factory=list)

    @model_validator(mode="after")
    def _validate_graph(self) -> "WorkflowDefinition":
        errors = validate_dag(
            [node.id for node in self.nodes],
            [(edge.source, edge.target) for edge in self.edges],
        )
        if errors:
            raise ValueError("; ".join(errors))
        for edge in self.edges:
            if not edge.id:
                edge.id = f"e-{edge.source}-{edge.target}"
        return self

    def execution_order(self) -> List[str]:
        return topological_sort(
            [node.id for node in self.nodes],
            [(edge.source, edge.target) for edge in self.edges],
        )


class _WorkflowValidators(BaseModel):
    @field_validator("name", mode="before", check_fields=False)
    @classmethod
    def _strip_name(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value

    @field_validator("description", mode="before", check_fields=False)
    @classmethod
    def _blank_description(cls, value: Any) -> Any:
        return blank_to_none(value)


class WorkflowCreate(_WorkflowValidators):
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = Field(None, max_length=5000)
    is_active: bool = True
    definition: WorkflowDefinition = Field(default_factory=WorkflowDefinition)


class WorkflowUpdate(_WorkflowValidators):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = Field(None, max_length=5000)
    is_active: Optional[bool] = None
    definition: Optional[WorkflowDefinition] = None


class WorkflowExecutionBrief(ORMModel):
    id: int
    status: ExecutionStatus
    triggered_by: str
    created_at: UTCDateTime
    started_at: Optional[UTCDateTime] = None
    finished_at: Optional[UTCDateTime] = None


class WorkflowRead(ORMModel):
    id: int
    name: str
    description: Optional[str] = None
    definition: WorkflowDefinition
    is_active: bool
    created_at: UTCDateTime
    updated_at: UTCDateTime
    node_count: int = 0
    schedule_count: int = 0
    last_execution: Optional[WorkflowExecutionBrief] = None


class WorkflowExecutionRead(ORMModel):
    id: int
    workflow_id: int
    workflow_name: Optional[str] = None
    status: ExecutionStatus
    triggered_by: str
    created_at: UTCDateTime
    started_at: Optional[UTCDateTime] = None
    finished_at: Optional[UTCDateTime] = None
    duration_seconds: Optional[float] = None
    error_message: Optional[str] = None


class WorkflowExecutionDetail(WorkflowExecutionRead):
    node_executions: List[ExecutionRead] = Field(default_factory=list)
