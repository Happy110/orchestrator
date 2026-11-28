"""Audit log service — write audit events, query history."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import select, desc
from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def log(
    db: Session,
    *,
    action: str,
    resource_type: Optional[str] = None,
    resource_id: Optional[Any] = None,
    resource_name: Optional[str] = None,
    actor: str = "api",
    details: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
    status: str = "ok",
) -> AuditLog:
    entry = AuditLog(
        timestamp=_now_iso(),
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        resource_name=resource_name,
        actor=actor,
        details=details,
        ip_address=ip_address,
        status=status,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


def list_logs(
    db: Session,
    *,
    page: int = 1,
    page_size: int = 50,
    action: Optional[str] = None,
    resource_type: Optional[str] = None,
    actor: Optional[str] = None,
) -> tuple[List[AuditLog], int]:
    q = select(AuditLog)
    if action:
        q = q.where(AuditLog.action.ilike(f"%{action}%"))
    if resource_type:
        q = q.where(AuditLog.resource_type == resource_type)
    if actor:
        q = q.where(AuditLog.actor.ilike(f"%{actor}%"))

    from sqlalchemy import func
    count_q = select(func.count()).select_from(q.subquery())
    total = db.scalar(count_q) or 0

    rows = db.scalars(
        q.order_by(desc(AuditLog.timestamp))
         .offset((page - 1) * page_size)
         .limit(page_size)
    ).all()
    return list(rows), total
