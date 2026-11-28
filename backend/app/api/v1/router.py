"""Assemble all v1 routers."""

from fastapi import APIRouter

from app.api.v1 import (
    audit_logs,
    credentials,
    dashboard,
    executions,
    jobs,
    monitoring,
    schedules,
    sse,
    variables,
    workflows,
)

api_router = APIRouter()
api_router.include_router(jobs.router,        prefix="/jobs",        tags=["jobs"])
api_router.include_router(schedules.router,   prefix="/schedules",   tags=["schedules"])
api_router.include_router(workflows.router,                          tags=["workflows"])
api_router.include_router(executions.router,  prefix="/executions",  tags=["executions"])
api_router.include_router(variables.router,   prefix="/variables",   tags=["variables"])
api_router.include_router(credentials.router, prefix="/credentials", tags=["credentials"])
api_router.include_router(monitoring.router,  prefix="/monitoring",  tags=["monitoring"])
api_router.include_router(audit_logs.router,  prefix="/audit-logs",  tags=["audit"])
api_router.include_router(dashboard.router,                          tags=["dashboard"])
api_router.include_router(sse.router,                                tags=["events"])
