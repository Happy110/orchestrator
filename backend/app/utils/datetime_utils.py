"""Datetime helpers.

The database stores naive UTC datetimes everywhere. These helpers convert
between naive-UTC (storage) and aware-UTC (APScheduler / serialization).
"""

from datetime import datetime, timezone
from typing import Optional


def utcnow() -> datetime:
    """Current time as a naive UTC datetime (storage format)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_naive_utc(value: Optional[datetime]) -> Optional[datetime]:
    """Convert any datetime to naive UTC. Naive input is assumed to be UTC."""
    if value is None:
        return None
    if value.tzinfo is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


def to_aware_utc(value: Optional[datetime]) -> Optional[datetime]:
    """Convert any datetime to an aware UTC datetime. Naive input is assumed to be UTC."""
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def isoformat_utc(value: Optional[datetime]) -> Optional[str]:
    """ISO-8601 string with a trailing ``Z`` (millisecond precision)."""
    aware = to_aware_utc(value)
    if aware is None:
        return None
    return aware.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def start_of_day(value: datetime) -> datetime:
    return value.replace(hour=0, minute=0, second=0, microsecond=0)
