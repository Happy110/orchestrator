"""Job schemas."""

import json
import re
from typing import Any, Dict, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from app.models.job import JobType
from app.schemas.common import ORMModel, UTCDateTime, blank_to_none
from app.schemas.execution import ExecutionBrief

ENV_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def stringify_env_value(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (dict, list)):
        return json.dumps(value)
    return str(value)


def normalize_env_vars(value: Any, *, strict: bool = True) -> Dict[str, str]:
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError("env_vars must be an object of NAME: value pairs")
    result: Dict[str, str] = {}
    for raw_key, raw_value in value.items():
        key = str(raw_key).strip()
        if strict and not ENV_NAME_RE.match(key):
            raise ValueError(
                f"Invalid environment variable name '{key}': use letters, digits and "
                "underscores, not starting with a digit"
            )
        result[key] = stringify_env_value(raw_value)
    return result


def validate_job_target(command: Optional[str], script_path: Optional[str]) -> None:
    """A job runs either an inline command/script or a script file."""
    has_command = bool(command and command.strip())
    has_script = bool(script_path and script_path.strip())
    if not has_command and not has_script:
        raise ValueError("Either 'command' or 'script_path' must be provided")
    if has_command and has_script:
        raise ValueError("Provide either 'command' or 'script_path', not both")


class _JobValidators(BaseModel):
    @field_validator("name", mode="before", check_fields=False)
    @classmethod
    def _strip_name(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value

    @field_validator(
        "description", "script_path", "working_dir", "project", mode="before", check_fields=False
    )
    @classmethod
    def _blank_to_none(cls, value: Any) -> Any:
        return blank_to_none(value)

    @field_validator("command", mode="before", check_fields=False)
    @classmethod
    def _blank_command(cls, value: Any) -> Any:
        # Keep inner whitespace/newlines of scripts, only drop empty values.
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("env_vars", mode="before", check_fields=False)
    @classmethod
    def _normalize_env(cls, value: Any) -> Any:
        return normalize_env_vars(value)


class JobCreate(_JobValidators):
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = Field(None, max_length=5000)
    job_type: JobType
    command: Optional[str] = Field(None, max_length=100_000)
    script_path: Optional[str] = Field(None, max_length=1024)
    working_dir: Optional[str] = Field(None, max_length=1024)
    env_vars: Dict[str, str] = Field(default_factory=dict)
    project: Optional[str] = Field(None, max_length=100)
    is_active: bool = True
    timeout: Optional[int] = Field(None, ge=1, le=604_800, description="Seconds")
    max_retries: int = Field(0, ge=0, le=20)
    retry_delay: int = Field(60, ge=0, le=86_400, description="Seconds between retries")

    @model_validator(mode="after")
    def _check_target(self) -> "JobCreate":
        validate_job_target(self.command, self.script_path)
        return self


class JobUpdate(_JobValidators):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = Field(None, max_length=5000)
    job_type: Optional[JobType] = None
    command: Optional[str] = Field(None, max_length=100_000)
    script_path: Optional[str] = Field(None, max_length=1024)
    working_dir: Optional[str] = Field(None, max_length=1024)
    env_vars: Optional[Dict[str, str]] = None
    project: Optional[str] = Field(None, max_length=100)
    is_active: Optional[bool] = None
    timeout: Optional[int] = Field(None, ge=1, le=604_800)
    max_retries: Optional[int] = Field(None, ge=0, le=20)
    retry_delay: Optional[int] = Field(None, ge=0, le=86_400)


class JobCloneRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)


class JobRead(ORMModel):
    id: int
    name: str
    description: Optional[str] = None
    job_type: JobType
    command: Optional[str] = None
    script_path: Optional[str] = None
    working_dir: Optional[str] = None
    env_vars: Dict[str, str] = Field(default_factory=dict)
    project: Optional[str] = None
    is_active: bool
    timeout: Optional[int] = None
    max_retries: int
    retry_delay: int
    created_at: UTCDateTime
    updated_at: UTCDateTime
    last_execution: Optional[ExecutionBrief] = None
    next_run: Optional[UTCDateTime] = None
    schedule_count: int = 0

    @field_validator("env_vars", mode="before")
    @classmethod
    def _stringify_env(cls, value: Any) -> Any:
        return normalize_env_vars(value, strict=False)
