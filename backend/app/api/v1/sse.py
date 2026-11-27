"""Server-Sent Events: the in-process event bus and the ``/events`` endpoint.

Event types
-----------
* ``execution.created`` / ``execution.updated`` - execution summary payload
* ``execution.log`` - ``{execution_id, stream, offset, data}`` live output chunk
* ``job.created`` / ``job.updated`` / ``job.deleted``
* ``schedule.created`` / ``schedule.updated`` / ``schedule.deleted``
* ``workflow.created`` / ``workflow.updated`` / ``workflow.deleted``
* ``workflow_execution.created`` / ``workflow_execution.updated``
* ``variable.created`` / ``variable.updated`` / ``variable.deleted``

``broadcast`` may be called from any thread (sync endpoints run in a thread
pool); delivery always happens on the event loop thread.
"""

import asyncio
import itertools
import json
from collections import deque
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from enum import Enum
from typing import Any, AsyncIterator, Deque, FrozenSet, Iterable, Optional, Set, Tuple

from fastapi import APIRouter, Header, Query, Request
from fastapi.responses import StreamingResponse

from app.config import settings
from app.utils.datetime_utils import isoformat_utc, utcnow
from app.utils.logging import get_logger

logger = get_logger(__name__)

router = APIRouter()

LOG_EVENT = "execution.log"
EXECUTION_EVENTS = frozenset({"execution.created", "execution.updated", LOG_EVENT})


def _json_default(value: Any) -> Any:
    if isinstance(value, datetime):
        return isoformat_utc(value)
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (set, frozenset)):
        return list(value)
    return str(value)


def format_sse(event: str, data: str, event_id: Optional[int] = None) -> str:
    lines = []
    if event_id is not None:
        lines.append(f"id: {event_id}")
    lines.append(f"event: {event}")
    for line in data.splitlines() or [""]:
        lines.append(f"data: {line}")
    return "\n".join(lines) + "\n\n"


@dataclass(eq=False)
class Subscriber:
    queue: "asyncio.Queue[Optional[str]]"
    execution_id: Optional[int] = None
    include_logs: bool = False
    topics: Optional[FrozenSet[str]] = None

    def wants(self, event: str, data: Any) -> bool:
        if self.topics is not None and event not in self.topics:
            return False
        if self.execution_id is not None:
            if event not in EXECUTION_EVENTS or not isinstance(data, dict):
                return False
            target = data.get("execution_id", data.get("id"))
            return target == self.execution_id
        if event == LOG_EVENT and not self.include_logs:
            return False
        return True


class EventManager:
    """Fan-out of application events to SSE subscribers."""

    def __init__(self, queue_size: int = 2000, history_size: int = 500) -> None:
        self._subscribers: Set[Subscriber] = set()
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._queue_size = queue_size
        self._history: Deque[Tuple[int, str, Any, str]] = deque(maxlen=history_size)
        self._ids = itertools.count(1)
        self._closed = False

    @property
    def closed(self) -> bool:
        return self._closed

    @property
    def subscriber_count(self) -> int:
        return len(self._subscribers)

    def set_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        """Bind to the application's event loop (called at startup)."""
        self._loop = loop
        self._closed = False

    def subscribe(
        self,
        *,
        execution_id: Optional[int] = None,
        include_logs: bool = False,
        topics: Optional[Iterable[str]] = None,
        last_event_id: Optional[int] = None,
    ) -> Subscriber:
        subscriber = Subscriber(
            queue=asyncio.Queue(maxsize=self._queue_size),
            execution_id=execution_id,
            include_logs=include_logs,
            topics=frozenset(topics) if topics else None,
        )
        if last_event_id is not None:
            for event_id, event, data, message in list(self._history):
                if event_id > last_event_id and subscriber.wants(event, data):
                    self._offer(subscriber, message)
        self._subscribers.add(subscriber)
        return subscriber

    def unsubscribe(self, subscriber: Subscriber) -> None:
        self._subscribers.discard(subscriber)

    def broadcast(self, event: str, data: Any) -> None:
        """Publish an event. Safe to call from any thread."""
        loop = self._loop
        try:
            running: Optional[asyncio.AbstractEventLoop] = asyncio.get_running_loop()
        except RuntimeError:
            running = None
        if running is not None and (loop is None or running is loop):
            self._dispatch(event, data)
        elif loop is not None and not loop.is_closed():
            try:
                loop.call_soon_threadsafe(self._dispatch, event, data)
            except RuntimeError:
                pass  # loop shutting down

    def _dispatch(self, event: str, data: Any) -> None:
        if event == LOG_EVENT and not self._subscribers:
            return
        try:
            payload = json.dumps(data, default=_json_default, ensure_ascii=False)
        except (TypeError, ValueError):
            logger.exception("Unable to serialize event", extra={"event": event})
            return
        event_id = next(self._ids)
        message = format_sse(event, payload, event_id)
        if event != LOG_EVENT:
            self._history.append((event_id, event, data, message))
        for subscriber in list(self._subscribers):
            if subscriber.wants(event, data):
                self._offer(subscriber, message)

    @staticmethod
    def _offer(subscriber: Subscriber, message: Optional[str]) -> None:
        try:
            subscriber.queue.put_nowait(message)
        except asyncio.QueueFull:
            # Slow consumer: drop the oldest event to make room.
            try:
                subscriber.queue.get_nowait()
            except asyncio.QueueEmpty:
                pass
            try:
                subscriber.queue.put_nowait(message)
            except asyncio.QueueFull:
                pass

    def shutdown(self) -> None:
        """Close every open stream (must run on the event loop thread)."""
        self._closed = True
        for subscriber in list(self._subscribers):
            self._offer(subscriber, None)

    def signal_shutdown(self) -> None:
        """Signal-handler friendly shutdown used when the server starts exiting."""
        self._closed = True
        loop = self._loop
        if loop is not None and not loop.is_closed():
            try:
                loop.call_soon_threadsafe(self.shutdown)
            except RuntimeError:
                pass


event_manager = EventManager()


def _install_uvicorn_shutdown_hook() -> None:
    """End SSE streams as soon as uvicorn receives a shutdown signal.

    Uvicorn waits for open connections before running the lifespan shutdown,
    so infinite SSE responses would otherwise block reloads and Ctrl+C.
    """
    try:
        from uvicorn.server import Server
    except Exception:  # noqa: BLE001 - uvicorn is optional at import time
        return
    original = Server.handle_exit
    if getattr(original, "_orchestrator_patched", False):
        return

    def handle_exit(self: Any, sig: int, frame: Any) -> None:
        event_manager.signal_shutdown()
        original(self, sig, frame)

    setattr(handle_exit, "_orchestrator_patched", True)
    Server.handle_exit = handle_exit  # type: ignore[method-assign]


_install_uvicorn_shutdown_hook()


@router.get("/events", summary="Subscribe to real-time events (Server-Sent Events)")
async def stream_events(
    request: Request,
    execution_id: Optional[int] = Query(
        None, description="Only stream status and log events of this execution"
    ),
    include_logs: bool = Query(False, description="Include live log events of all executions"),
    topics: Optional[str] = Query(None, description="Comma separated event types to receive"),
    last_event_id: Optional[str] = Header(None, alias="Last-Event-ID"),
) -> StreamingResponse:
    topic_set = {item.strip() for item in topics.split(",") if item.strip()} if topics else None
    last_id = int(last_event_id) if last_event_id and last_event_id.isdigit() else None
    subscriber = event_manager.subscribe(
        execution_id=execution_id,
        include_logs=include_logs,
        topics=topic_set,
        last_event_id=last_id,
    )
    heartbeat = max(1, settings.SSE_HEARTBEAT_SECONDS)

    async def event_stream() -> AsyncIterator[str]:
        try:
            yield "retry: 3000\n\n"
            yield format_sse(
                "connected",
                json.dumps({"server_time": isoformat_utc(utcnow()), "execution_id": execution_id}),
            )
            while not event_manager.closed:
                try:
                    message = await asyncio.wait_for(subscriber.queue.get(), timeout=heartbeat)
                except asyncio.TimeoutError:
                    if await request.is_disconnected():
                        break
                    yield ": heartbeat\n\n"
                    continue
                if message is None:
                    break
                yield message
        finally:
            event_manager.unsubscribe(subscriber)

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"},
    )
