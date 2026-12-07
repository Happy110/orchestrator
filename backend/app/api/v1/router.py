"""Assemble all v1 routers."""

from fastapi import APIRouter, Depends

from app.api.v1 import (
    audit_logs,
    auth,
    credentials,
    dashboard,
    executions,
    jobs,
    monitoring,
    roles,
    schedules,
    sse,
    templates,
    users,
    variables,
    workflows,
)
from app.utils.dependencies import check_permissions, get_current_user

api_router = APIRouter()

# Public endpoints
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])

# Protected endpoints — require auth + permission check
_protected = {"dependencies": [Depends(get_current_user), Depends(check_permissions)]}

api_router.include_router(jobs.router,        prefix="/jobs",        tags=["jobs"],        **_protected)
api_router.include_router(schedules.router,   prefix="/schedules",   tags=["schedules"],   **_protected)
api_router.include_router(workflows.router,                          tags=["workflows"],   **_protected)
api_router.include_router(executions.router,  prefix="/executions",  tags=["executions"],  **_protected)
api_router.include_router(variables.router,   prefix="/variables",   tags=["variables"],   **_protected)
api_router.include_router(credentials.router, prefix="/credentials", tags=["credentials"], **_protected)
api_router.include_router(monitoring.router,  prefix="/monitoring",  tags=["monitoring"],  **_protected)
api_router.include_router(audit_logs.router,  prefix="/audit-logs",  tags=["audit"],       **_protected)
api_router.include_router(dashboard.router,                          tags=["dashboard"],   **_protected)
api_router.include_router(sse.router,                                tags=["events"],      **_protected)

api_router.include_router(templates.router, tags=["workflow-templates"], **_protected)

# Admin-only (already enforced inside handlers, but also behind auth)
api_router.include_router(users.router, prefix="/users", tags=["users"], **_protected)
api_router.include_router(roles.router, prefix="/roles", tags=["roles"], **_protected)
