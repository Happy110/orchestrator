"""Unit tests for DAG helpers, triggers, encryption and the SSE event manager."""

import asyncio
from datetime import datetime

import pytest

from app.api.v1.sse import EventManager
from app.engine.triggers import (
    TriggerError,
    build_cron_trigger,
    convert_cron_day_of_week,
    describe_schedule,
    next_fire_times,
    validate_timezone,
)
from app.utils.dag import CycleError, find_cycle, topological_levels, topological_sort, validate_dag
from app.utils.encryption import decrypt_value, encrypt_value, mask_in_text, mask_secret


# --------------------------------------------------------------------- DAG
def test_topological_sort_orders_dependencies() -> None:
    order = topological_sort(["c", "b", "a"], [("a", "b"), ("b", "c")])
    assert order == ["a", "b", "c"]


def test_topological_levels_group_parallel_nodes() -> None:
    levels = topological_levels(["a", "b", "c", "d"], [("a", "c"), ("b", "c"), ("c", "d")])
    assert levels == [["a", "b"], ["c"], ["d"]]


def test_cycle_detection() -> None:
    assert find_cycle(["a", "b", "c"], [("a", "b"), ("b", "c"), ("c", "a")]) == ["a", "b", "c", "a"]
    with pytest.raises(CycleError):
        topological_sort(["a", "b"], [("a", "b"), ("b", "a")])


def test_validate_dag_reports_problems() -> None:
    errors = validate_dag(["a", "a", "b"], [("a", "x"), ("b", "b")])
    assert any("Duplicate node" in error for error in errors)
    assert any("does not exist" in error for error in errors)
    assert any("itself" in error for error in errors)
    assert validate_dag(["a", "b"], [("a", "b")]) == []


# ---------------------------------------------------------------- triggers
def test_cron_day_of_week_uses_crontab_numbering() -> None:
    assert convert_cron_day_of_week("1-5") == "mon,tue,wed,thu,fri"
    assert convert_cron_day_of_week("0") == "sun"
    assert convert_cron_day_of_week("7") == "sun"
    assert convert_cron_day_of_week("0-6") == "*"
    assert convert_cron_day_of_week("sat,sun") == "sun,sat"


def test_cron_trigger_next_runs() -> None:
    trigger = build_cron_trigger("30 9 * * 1-5", "UTC")
    runs = next_fire_times(trigger, 5, now=datetime(2026, 1, 2, 10, 0))  # Friday after 09:30
    assert runs[0] == datetime(2026, 1, 5, 9, 30)  # next Monday
    assert all(run.weekday() < 5 for run in runs)


def test_invalid_cron_and_timezone() -> None:
    with pytest.raises(TriggerError):
        build_cron_trigger("61 * * * *")
    with pytest.raises(TriggerError):
        build_cron_trigger("* * *")
    with pytest.raises(TriggerError):
        validate_timezone("Mars/Olympus")


def test_describe_schedule() -> None:
    assert describe_schedule("*/5 * * * *", None) == "Every 5 minutes"
    assert describe_schedule("0 2 * * *", None) == "Daily at 02:00"
    assert describe_schedule(None, 3600) == "Every hour"
    assert describe_schedule("@hourly", None) == "Every hour"


# -------------------------------------------------------------- encryption
def test_encryption_roundtrip_and_masking() -> None:
    token = encrypt_value("s3cr3t-value")
    assert token != "s3cr3t-value"
    assert decrypt_value(token) == "s3cr3t-value"
    assert mask_secret("anything") == "********"
    assert mask_in_text("token=s3cr3t-value;", ["s3cr3t-value"]) == "token=********;"


# --------------------------------------------------------------------- SSE
async def test_event_manager_filters_and_delivers() -> None:
    manager = EventManager()
    manager.set_loop(asyncio.get_running_loop())
    everything = manager.subscribe()
    only_execution = manager.subscribe(execution_id=7)

    manager.broadcast("job.updated", {"id": 1, "name": "x"})
    manager.broadcast("execution.log", {"execution_id": 7, "stream": "stdout", "offset": 0, "data": "hi"})
    manager.broadcast("execution.updated", {"id": 8, "status": "running"})

    first = everything.queue.get_nowait()
    assert first is not None and "event: job.updated" in first
    second = everything.queue.get_nowait()
    assert second is not None and "execution.updated" in second  # logs excluded by default
    assert everything.queue.empty()

    log_message = only_execution.queue.get_nowait()
    assert log_message is not None and "execution.log" in log_message
    assert only_execution.queue.empty()

    manager.shutdown()
    assert everything.queue.get_nowait() is None
