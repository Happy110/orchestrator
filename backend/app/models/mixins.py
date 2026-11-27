"""Reusable column types and mixins for ORM models."""

import enum
from datetime import datetime
from typing import Type

from sqlalchemy import JSON, DateTime, Enum as SAEnum
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.utils.datetime_utils import utcnow

# JSON on SQLite, JSONB on PostgreSQL.
JSONType = JSON().with_variant(JSONB(), "postgresql")


def enum_type(enum_cls: Type[enum.Enum], name: str) -> SAEnum:
    """Portable enum column stored as VARCHAR holding the enum *values*.

    Non-native enums avoid PostgreSQL ``CREATE TYPE`` migrations when new
    members are added later.
    """
    return SAEnum(
        enum_cls,
        name=name,
        native_enum=False,
        length=32,
        values_callable=lambda members: [member.value for member in members],
        validate_strings=True,
    )


class TimestampMixin:
    """Adds ``created_at`` / ``updated_at`` columns (naive UTC)."""

    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, onupdate=utcnow
    )
