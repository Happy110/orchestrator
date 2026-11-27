"""Shared schema building blocks."""

from datetime import datetime
from typing import Any, Generic, List, Optional, TypeVar

from pydantic import AfterValidator, BaseModel, ConfigDict, PlainSerializer
from typing_extensions import Annotated

from app.utils.datetime_utils import isoformat_utc, to_naive_utc

T = TypeVar("T")


def _serialize_datetime(value: datetime) -> Optional[str]:
    return isoformat_utc(value)


# Output datetimes: stored as naive UTC, serialized as ISO-8601 with "Z".
UTCDateTime = Annotated[
    datetime, PlainSerializer(_serialize_datetime, return_type=str, when_used="json")
]

# Input datetimes: any timezone accepted, normalized to naive UTC for storage.
InputDateTime = Annotated[datetime, AfterValidator(to_naive_utc)]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    items: List[T]
    total: int
    page: int
    page_size: int
    pages: int


class MessageResponse(BaseModel):
    message: str


def page_count(total: int, page_size: int) -> int:
    if page_size <= 0:
        return 1
    return max(1, (total + page_size - 1) // page_size)


def blank_to_none(value: Any) -> Any:
    """Strip strings and turn empty strings into None."""
    if isinstance(value, str):
        stripped = value.strip()
        return stripped or None
    return value
