"""Schedule schemas."""

from typing import Any, List, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.common import InputDateTime, ORMModel, UTCDateTime, blank_to_none


class _ScheduleValidators(BaseModel):
    @field_validator("cron_expression", mode="before", check_fields=False)
    @classmethod
    def _normalize_cron(cls, value: Any) -> Any:
        value = blank_to_none(value)
        if isinstance(value, str):
            value = " ".join(value.split())
        return value

    @field_validator("timezone", mode="before", check_fields=False)
    @classmethod
    def _normalize_timezone(cls, value: Any) -> Any:
        if value is None:
            return value
        return blank_to_none(value) or "UTC"


class ScheduleCreate(_ScheduleValidators):
    job_id: Optional[int] = Field(None, ge=1)
    workflow_id: Optional[int] = Field(None, ge=1)
    cron_expression: Optional[str] = Field(None, max_length=120)
    interval_seconds: Optional[int] = Field(None, ge=1, le=31_536_000)
    start_date: Optional[InputDateTime] = None
    end_date: Optional[InputDateTime] = None
    timezone: str = Field("UTC", max_length=64)
    is_enabled: bool = True

    @model_validator(mode="after")
    def _check_consistency(self) -> "ScheduleCreate":
        if (self.job_id is None) == (self.workflow_id is None):
            raise ValueError("Exactly one of 'job_id' or 'workflow_id' must be provided")
        if (self.cron_expression is None) == (self.interval_seconds is None):
            raise ValueError("Exactly one of 'cron_expression' or 'interval_seconds' must be provided")
        if self.start_date and self.end_date and self.end_date <= self.start_date:
            raise ValueError("'end_date' must be after 'start_date'")
        return self


class ScheduleUpdate(_ScheduleValidators):
    job_id: Optional[int] = Field(None, ge=1)
    workflow_id: Optional[int] = Field(None, ge=1)
    cron_expression: Optional[str] = Field(None, max_length=120)
    interval_seconds: Optional[int] = Field(None, ge=1, le=31_536_000)
    start_date: Optional[InputDateTime] = None
    end_date: Optional[InputDateTime] = None
    timezone: Optional[str] = Field(None, max_length=64)
    is_enabled: Optional[bool] = None


class ScheduleRead(ORMModel):
    id: int
    job_id: Optional[int] = None
    workflow_id: Optional[int] = None
    target_type: str
    target_name: Optional[str] = None
    cron_expression: Optional[str] = None
    interval_seconds: Optional[int] = None
    start_date: Optional[UTCDateTime] = None
    end_date: Optional[UTCDateTime] = None
    timezone: str
    is_enabled: bool
    next_run: Optional[UTCDateTime] = None
    last_run: Optional[UTCDateTime] = None
    created_at: UTCDateTime
    updated_at: UTCDateTime
    description: str = ""


class SchedulePreviewRequest(_ScheduleValidators):
    cron_expression: Optional[str] = Field(None, max_length=120)
    interval_seconds: Optional[int] = Field(None, ge=1, le=31_536_000)
    timezone: str = Field("UTC", max_length=64)
    start_date: Optional[InputDateTime] = None
    end_date: Optional[InputDateTime] = None
    count: int = Field(5, ge=1, le=50)

    @model_validator(mode="after")
    def _check_trigger(self) -> "SchedulePreviewRequest":
        if (self.cron_expression is None) == (self.interval_seconds is None):
            raise ValueError("Exactly one of 'cron_expression' or 'interval_seconds' must be provided")
        return self


class SchedulePreviewResponse(BaseModel):
    description: str
    next_runs: List[UTCDateTime]
