"""Build APScheduler triggers from schedule definitions.

Cron expressions use standard crontab semantics:

* 5 fields: ``minute hour day-of-month month day-of-week``
* 6 fields: ``second minute hour day-of-month month day-of-week``
* aliases: ``@hourly``, ``@daily``, ``@midnight``, ``@weekly``, ``@monthly``, ``@yearly``

Day-of-week numbers follow crontab (0 or 7 = Sunday) and are translated to
APScheduler's weekday names, which otherwise treats 0 as Monday.
"""

from datetime import datetime, timedelta
from typing import List, Optional

import pytz
from apscheduler.triggers.base import BaseTrigger
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger

from app.utils.datetime_utils import to_aware_utc, to_naive_utc

CRON_ALIASES = {
    "@yearly": "0 0 1 1 *",
    "@annually": "0 0 1 1 *",
    "@monthly": "0 0 1 * *",
    "@weekly": "0 0 * * 0",
    "@daily": "0 0 * * *",
    "@midnight": "0 0 * * *",
    "@hourly": "0 * * * *",
}

_CRON_DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
_DAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]


class TriggerError(ValueError):
    """Raised for invalid cron expressions, intervals or timezones."""


def validate_timezone(name: Optional[str]) -> str:
    candidate = (name or "UTC").strip() or "UTC"
    try:
        return str(pytz.timezone(candidate).zone)
    except pytz.UnknownTimeZoneError as exc:
        raise TriggerError(f"Unknown timezone '{candidate}'") from exc


def list_timezones() -> List[str]:
    return list(pytz.common_timezones)


def _dow_number(token: str) -> int:
    token = token.strip().lower()
    if token.isdigit():
        value = int(token)
        if value > 7:
            raise TriggerError(f"Day-of-week value '{token}' must be between 0 and 7")
        return value
    if token in _CRON_DAY_NAMES:
        return _CRON_DAY_NAMES.index(token)
    raise TriggerError(f"Invalid day-of-week value '{token}'")


def convert_cron_day_of_week(field: str) -> str:
    """Translate a crontab day-of-week field into APScheduler weekday names."""
    field = field.strip().lower()
    if field in ("*", "?"):
        return "*"
    days: List[int] = []
    for part in field.split(","):
        part = part.strip()
        if not part:
            raise TriggerError("Empty entry in day-of-week field")
        step = 1
        base = part
        if "/" in part:
            base, step_text = part.split("/", 1)
            if not step_text.isdigit() or int(step_text) < 1:
                raise TriggerError(f"Invalid day-of-week step '{step_text}'")
            step = int(step_text)
        if base in ("*", "?"):
            start, end = 0, 6
        elif "-" in base:
            first, last = base.split("-", 1)
            start, end = _dow_number(first), _dow_number(last)
            if end < start:
                end += 7
        else:
            start = _dow_number(base)
            end = 6 if "/" in part else start
        for value in range(start, end + 1, step):
            day = value % 7
            if day not in days:
                days.append(day)
    if len(days) == 7:
        return "*"
    return ",".join(_CRON_DAY_NAMES[day] for day in sorted(days))


def normalize_cron(expression: str) -> str:
    expr = " ".join((expression or "").strip().split())
    return CRON_ALIASES.get(expr.lower(), expr)


def build_cron_trigger(
    expression: str,
    timezone: str = "UTC",
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
) -> CronTrigger:
    expr = normalize_cron(expression)
    if not expr:
        raise TriggerError("Cron expression is empty")
    fields = expr.split(" ")
    if len(fields) == 5:
        second = "0"
        minute, hour, day, month, day_of_week = fields
    elif len(fields) == 6:
        second, minute, hour, day, month, day_of_week = fields
    else:
        raise TriggerError(
            "Cron expression must have 5 fields (minute hour day month day-of-week) "
            "or 6 fields (second minute hour day month day-of-week)"
        )
    if day == "?":
        day = "*"
    tz = validate_timezone(timezone)
    try:
        return CronTrigger(
            second=second,
            minute=minute,
            hour=hour,
            day=day,
            month=month,
            day_of_week=convert_cron_day_of_week(day_of_week),
            timezone=tz,
            start_date=to_aware_utc(start_date),
            end_date=to_aware_utc(end_date),
        )
    except TriggerError:
        raise
    except (ValueError, TypeError) as exc:
        raise TriggerError(f"Invalid cron expression '{expression}': {exc}") from exc


def build_interval_trigger(
    seconds: int,
    timezone: str = "UTC",
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
) -> IntervalTrigger:
    if seconds is None or int(seconds) < 1:
        raise TriggerError("Interval must be at least 1 second")
    tz = validate_timezone(timezone)
    try:
        return IntervalTrigger(
            seconds=int(seconds),
            timezone=tz,
            start_date=to_aware_utc(start_date),
            end_date=to_aware_utc(end_date),
        )
    except (ValueError, TypeError) as exc:
        raise TriggerError(f"Invalid interval: {exc}") from exc


def build_trigger(
    cron_expression: Optional[str],
    interval_seconds: Optional[int],
    timezone: str = "UTC",
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
) -> BaseTrigger:
    if cron_expression:
        return build_cron_trigger(cron_expression, timezone, start_date, end_date)
    if interval_seconds:
        return build_interval_trigger(interval_seconds, timezone, start_date, end_date)
    raise TriggerError("Either a cron expression or an interval is required")


def next_fire_times(trigger: BaseTrigger, count: int = 5, now: Optional[datetime] = None) -> List[datetime]:
    """Return up to ``count`` upcoming fire times as naive UTC datetimes."""
    current = to_aware_utc(now) if now else datetime.now(pytz.utc)
    previous: Optional[datetime] = None
    results: List[datetime] = []
    for _ in range(max(0, count)):
        fire_time = trigger.get_next_fire_time(previous, current)
        if fire_time is None:
            break
        naive = to_naive_utc(fire_time)
        if naive is not None:
            results.append(naive)
        previous = fire_time
        current = fire_time + timedelta(microseconds=1)
    return results


def describe_interval(seconds: int) -> str:
    for size, unit in ((86400, "day"), (3600, "hour"), (60, "minute"), (1, "second")):
        if seconds % size == 0:
            amount = seconds // size
            return f"Every {unit}" if amount == 1 else f"Every {amount} {unit}s"
    return f"Every {seconds} seconds"


def describe_cron(expression: str) -> str:
    raw = " ".join((expression or "").strip().split())
    alias_labels = {
        "@yearly": "Yearly on January 1st at 00:00",
        "@annually": "Yearly on January 1st at 00:00",
        "@monthly": "Monthly on day 1 at 00:00",
        "@weekly": "Weekly on Sunday at 00:00",
        "@daily": "Daily at 00:00",
        "@midnight": "Daily at 00:00",
        "@hourly": "Every hour",
    }
    if raw.lower() in alias_labels:
        return alias_labels[raw.lower()]
    fields = raw.split(" ")
    if len(fields) != 5:
        return f"Cron: {raw}"
    minute, hour, day, month, dow = fields
    if fields == ["*", "*", "*", "*", "*"]:
        return "Every minute"
    if minute.startswith("*/") and minute[2:].isdigit() and [hour, day, month, dow] == ["*"] * 4:
        return describe_interval(int(minute[2:]) * 60)
    if minute.isdigit() and hour == "*" and [day, month, dow] == ["*"] * 3:
        return "Every hour" if minute == "0" else f"Every hour at minute {int(minute)}"
    if minute.isdigit() and hour.startswith("*/") and hour[2:].isdigit() and [day, month, dow] == ["*"] * 3:
        return f"Every {int(hour[2:])} hours at minute {int(minute)}"
    if minute.isdigit() and hour.isdigit() and day == "*" and month == "*":
        at = f"{int(hour):02d}:{int(minute):02d}"
        if dow in ("*", "?"):
            return f"Daily at {at}"
        if dow in ("1-5", "mon-fri"):
            return f"Weekdays at {at}"
        if dow in ("0,6", "6,0", "sat,sun", "sun,sat"):
            return f"Weekends at {at}"
        try:
            names = convert_cron_day_of_week(dow)
            if names != "*":
                labels = [_DAY_LABELS[_CRON_DAY_NAMES.index(name)] for name in names.split(",")]
                return f"Weekly on {', '.join(labels)} at {at}"
        except TriggerError:
            pass
    if minute.isdigit() and hour.isdigit() and day.isdigit() and month == "*" and dow == "*":
        return f"Monthly on day {int(day)} at {int(hour):02d}:{int(minute):02d}"
    return f"Cron: {raw}"


def describe_schedule(cron_expression: Optional[str], interval_seconds: Optional[int]) -> str:
    if cron_expression:
        return describe_cron(cron_expression)
    if interval_seconds:
        return describe_interval(int(interval_seconds))
    return "No trigger"
