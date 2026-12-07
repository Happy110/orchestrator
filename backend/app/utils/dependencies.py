"""FastAPI dependencies: get_current_user, role guards, permission checks."""

from typing import Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.services.auth_service import decode_token

_bearer = HTTPBearer(auto_error=False)

_PATH_RESOURCE: dict[str, str] = {
    "/jobs":        "jobs",
    "/workflows":   "workflows",
    "/executions":  "executions",
    "/variables":   "variables",
    "/schedules":   "schedules",
    "/users":       "users",
    "/roles":       "system_roles",
    "/settings":    "settings",
    "/credentials": "settings",
}

_METHOD_ACTION: dict[str, str] = {
    "GET":    "read",
    "POST":   "edit",
    "PUT":    "edit",
    "PATCH":  "edit",
    "DELETE": "delete",
}


def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if not creds:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    payload = decode_token(creds.credentials)
    if not payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload")
    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin role required")
    return current_user


def require_operator(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role == "viewer":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Operator or admin role required")
    return current_user


def check_permissions(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    if current_user.role == "admin":
        return

    path = request.url.path
    resource: Optional[str] = None
    for prefix, res in _PATH_RESOURCE.items():
        if f"/api/v1{prefix}" in path:
            resource = res
            break
    if resource is None:
        return

    action = _METHOD_ACTION.get(request.method, "read")

    from app.models.role import Role
    role_obj = db.query(Role).filter(Role.name == current_user.role).first()
    if role_obj is None:
        if action == "delete":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Your role '{current_user.role}' has no delete permission for {resource}.",
            )
        return

    perms = role_obj.permissions or {}
    resource_perms = perms.get(resource, {})
    allowed = resource_perms.get(action, False)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Your role '{current_user.role}' does not have {action} permission for {resource}.",
        )
