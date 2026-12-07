"""FastAPI application entrypoint.

Run (from the ``backend`` directory)::

    uvicorn app.main:app --reload
"""

import asyncio
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncIterator, Dict

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import IntegrityError
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.api.v1.router import api_router
from app.api.v1.sse import event_manager
from app.config import BASE_DIR, settings
from app.database import SessionLocal, check_database_connection
from app.engine.executor import executor
from app.engine.scheduler import scheduler
from app.engine.workflow_engine import workflow_engine
from app.exceptions import AppError
from app.services import schedule_service
from app.utils.encryption import EncryptionError
from app.utils.logging import get_logger, setup_logging

setup_logging(settings.LOG_LEVEL, settings.LOG_FORMAT)
logger = get_logger("app.main")


def run_migrations() -> None:
    """Apply Alembic migrations up to ``head``."""
    from alembic import command
    from alembic.config import Config

    config = Config(str(BASE_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BASE_DIR / "alembic"))
    # ConfigParser interpolation: escape '%' (e.g. URL-encoded passwords).
    config.set_main_option("sqlalchemy.url", settings.database_url.replace("%", "%%"))
    config.attributes["configure_logger"] = False
    command.upgrade(config, "head")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    event_manager.set_loop(asyncio.get_running_loop())
    if settings.uses_default_secret:
        logger.warning(
            "SECRET_KEY uses the default value. This is fine for local development; "
            "set a strong secret before storing real secrets."
        )
    settings.workspace_path.mkdir(parents=True, exist_ok=True)
    settings.venv_base_path.mkdir(parents=True, exist_ok=True)

    if settings.AUTO_MIGRATE:
        await asyncio.to_thread(run_migrations)

    with SessionLocal() as db:
        from app.services.auth_service import seed_admin, seed_default_roles
        seed_default_roles(db)
        seed_admin(db)
        executor.recover_orphans(db)
        workflow_engine.recover_orphans(db)
        if settings.SCHEDULER_ENABLED:
            schedule_service.start_scheduler(db)

    logger.info(
        "Application started",
        extra={
            "version": settings.VERSION,
            "database": settings.database_url.split(":", 1)[0],
            "scheduler": settings.SCHEDULER_ENABLED,
            "max_workers": settings.SCHEDULER_MAX_WORKERS,
        },
    )
    try:
        yield
    finally:
        scheduler.shutdown(wait=False)
        await workflow_engine.shutdown()
        await executor.shutdown()
        event_manager.shutdown()
        await asyncio.sleep(0)
        logger.info("Application stopped")


class RequestContextMiddleware:
    """Adds an ``X-Request-ID`` header and logs slow/failed requests.

    Implemented as pure ASGI middleware so streaming (SSE) responses are not buffered.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        request_id = ""
        for name, value in scope.get("headers", []):
            if name == b"x-request-id":
                request_id = value.decode("latin-1")[:100]
                break
        request_id = request_id or uuid.uuid4().hex
        started = time.perf_counter()
        status_code: Dict[str, int] = {}

        async def send_wrapper(message: Message) -> None:
            if message["type"] == "http.response.start":
                status_code["value"] = int(message["status"])
                MutableHeaders(scope=message).append("X-Request-ID", request_id)
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            path = scope.get("path", "")
            if not path.endswith("/events"):
                elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
                status = status_code.get("value", 500)
                extra = {
                    "request_id": request_id,
                    "method": scope.get("method"),
                    "path": path,
                    "status": status,
                    "duration_ms": elapsed_ms,
                }
                if status >= 500:
                    logger.warning("Request failed", extra=extra)
                elif elapsed_ms > 2000:
                    logger.info("Slow request", extra=extra)
                else:
                    logger.debug("Request handled", extra=extra)


def create_app() -> FastAPI:
    application = FastAPI(
        title=settings.PROJECT_NAME,
        version=settings.VERSION,
        description="Job orchestration and scheduling platform: jobs, schedules, DAG workflows, "
        "executions with live logs, and encrypted variables.",
        debug=settings.DEBUG,
        lifespan=lifespan,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Request-ID"],
    )
    application.add_middleware(RequestContextMiddleware)

    @application.exception_handler(AppError)
    async def _app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
        content: Dict[str, Any] = {"detail": exc.message}
        if exc.details is not None:
            content["errors"] = exc.details
        return JSONResponse(status_code=exc.status_code, content=content)

    @application.exception_handler(IntegrityError)
    async def _integrity_error_handler(_request: Request, exc: IntegrityError) -> JSONResponse:
        logger.warning("Database integrity error", extra={"error": str(exc.orig)})
        return JSONResponse(
            status_code=409,
            content={"detail": "The request conflicts with existing data (duplicate or constraint violation)"},
        )

    @application.exception_handler(EncryptionError)
    async def _encryption_error_handler(_request: Request, exc: EncryptionError) -> JSONResponse:
        logger.error("Encryption error", extra={"error": str(exc)})
        return JSONResponse(status_code=500, content={"detail": str(exc)})

    application.include_router(api_router, prefix=settings.API_V1_PREFIX)

    def _health() -> JSONResponse:
        database_ok = check_database_connection()
        if not settings.SCHEDULER_ENABLED:
            scheduler_state = "disabled"
        else:
            scheduler_state = "running" if scheduler.running else "stopped"
        payload = {
            "status": "ok" if database_ok else "degraded",
            "database": "ok" if database_ok else "unavailable",
            "scheduler": scheduler_state,
            "version": settings.VERSION,
        }
        return JSONResponse(payload, status_code=200 if database_ok else 503)

    application.add_api_route("/health", _health, methods=["GET"], tags=["health"], summary="Health check")
    application.add_api_route(
        f"{settings.API_V1_PREFIX}/health", _health, methods=["GET"], tags=["health"], summary="Health check"
    )

    _configure_frontend(application)
    return application


def _configure_frontend(application: FastAPI) -> None:
    """Serve the built React app (frontend/dist) when available, else a JSON index at '/'."""
    dist: Path = settings.frontend_dist_path
    index_file = dist / "index.html"
    if not (settings.SERVE_FRONTEND and index_file.is_file()):

        @application.get("/", include_in_schema=False)
        def _root() -> Dict[str, str]:
            return {
                "name": settings.PROJECT_NAME,
                "version": settings.VERSION,
                "docs": "/docs",
                "api": settings.API_V1_PREFIX,
            }

        return

    assets = dist / "assets"
    if assets.is_dir():
        application.mount("/assets", StaticFiles(directory=str(assets)), name="assets")
    api_prefix = settings.API_V1_PREFIX.strip("/")
    dist_root = dist.resolve()

    @application.get("/{full_path:path}", include_in_schema=False)
    async def _spa(full_path: str) -> FileResponse:
        if full_path.startswith(api_prefix) or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not Found")
        if full_path:
            candidate = (dist_root / full_path).resolve()
            if candidate.is_file() and dist_root in candidate.parents:
                return FileResponse(str(candidate))
        return FileResponse(str(index_file))

    logger.info("Serving frontend build", extra={"path": str(dist_root)})


app = create_app()
