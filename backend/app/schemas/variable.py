"""Variable schemas."""

import json
from typing import Any, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from app.models.variable import VariableScope, VariableType
from app.schemas.common import ORMModel, UTCDateTime, blank_to_none

VARIABLE_NAME_PATTERN = r"^[A-Za-z_][A-Za-z0-9_]*$"


def _coerce_value(value: Any) -> Any:
    if value is None or isinstance(value, str):
        return value
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (dict, list)):
        return json.dumps(value)
    return str(value)


class _VariableValidators(BaseModel):
    @field_validator("name", mode="before", check_fields=False)
    @classmethod
    def _strip_name(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value

    @field_validator("project", "description", mode="before", check_fields=False)
    @classmethod
    def _blank_to_none(cls, value: Any) -> Any:
        return blank_to_none(value)

    @field_validator("value", mode="before", check_fields=False)
    @classmethod
    def _coerce(cls, value: Any) -> Any:
        return _coerce_value(value)


class VariableCreate(_VariableValidators):
    name: str = Field(..., min_length=1, max_length=255, pattern=VARIABLE_NAME_PATTERN)
    value: str = Field("", max_length=100_000)
    var_type: VariableType = VariableType.STRING
    scope: VariableScope = VariableScope.GLOBAL
    project: Optional[str] = Field(None, max_length=100)
    description: Optional[str] = Field(None, max_length=5000)

    @model_validator(mode="after")
    def _check_scope(self) -> "VariableCreate":
        if self.scope == VariableScope.PROJECT and not self.project:
            raise ValueError("'project' is required for project scoped variables")
        if self.scope == VariableScope.GLOBAL:
            self.project = None
        return self


class VariableUpdate(_VariableValidators):
    name: Optional[str] = Field(None, min_length=1, max_length=255, pattern=VARIABLE_NAME_PATTERN)
    # For secrets, omit (or send null) to keep the current value.
    value: Optional[str] = Field(None, max_length=100_000)
    var_type: Optional[VariableType] = None
    scope: Optional[VariableScope] = None
    project: Optional[str] = Field(None, max_length=100)
    description: Optional[str] = Field(None, max_length=5000)


class VariableRead(ORMModel):
    id: int
    name: str
    # Secret values are always masked.
    value: Optional[str] = None
    var_type: VariableType
    scope: VariableScope
    project: Optional[str] = None
    description: Optional[str] = None
    is_encrypted: bool
    created_at: UTCDateTime
    updated_at: UTCDateTime
