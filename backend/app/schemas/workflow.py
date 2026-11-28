"""Workflow schemas, including the DAG definition format."""

from typing import Any, List, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from app.models.execution import ExecutionStatus
from app.schemas.common import ORMModel, UTCDateTime, blank_to_none
from app.schemas.execution import ExecutionRead
from app.utils.dag import topological_sort, validate_dag


class NodePosition(BaseModel):
    x: float = 0.0
    y: float = 0.0


class WorkflowNode(BaseModel):
    id: str = Field(..., min_length=1, max_length=100)
    # Exactly one of job_id or workflow_id must be set
    job_id: Optional[int] = Field(None, ge=1)
    job_name: Optional[str] = Field(None, max_length=255)
    workflow_id: Optional[int] = Field(None, ge=1)
    workflow_name: Optional[str] = Field(None, max_length=255)
    node_type: Optional[str] = Field(None, max_length=32)   # 'job' | 'workflow'
    label: Optional[str] = Field(None, max_length=255)
    position: NodePosition = Field(default_factory=NodePosition)

    @model_validator(mode="after")
    def _check_target(self) -> "WorkflowNode":
        has_job = self.job_id is not None
        has_wf  = self.workflow_id is not None
        if not has_job and not has_wf:
            raise ValueError("Each node must have either 'job_id' or 'workflow_id'")
        if has_job and has_wf:
            raise ValueError("A node cannot have both 'job_id' and 'workflow_id'")
        # Normalise node_type
        if self.node_type is None:
            self.node_type = "workflow" if has_wf else "job"
        return self


class WorkflowEdge(BaseModel):
    id: Optional[str] = Field(None, max_length=250)
    source: str = Field(..., min_length=1, max_length=100)
    target: str = Field(..., min_length=1, max_length=100)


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
