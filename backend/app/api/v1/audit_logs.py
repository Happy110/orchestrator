"""Audit log endpoints."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.services import audit_service

router = APIRouter()


class AuditLogRead(BaseModel):
    id: int
    timestamp: str
    action: str
    resource_type: Optional[str] = None
    resource_id: Optional[str] = None
    resource_name: Optional[str] = None
    actor: str
    details: Optional[Dict[str, Any]] = None
    ip_address: Optional[str] = None
    status: str

    class Config:
        from_attributes = True


class AuditLogPage(BaseModel):
    items: List[AuditLogRead]
    total: int
    page: int
    page_size: int


@router.get("", response_model=AuditLogPage)
def list_audit_logs(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    action: Optional[str] = Query(None),
    resource_type: Optional[str] = Query(None),
    actor: Optional[str] = Query(None),
    db: Session = Depends(get_db),
) -> AuditLogPage:
    rows, total = audit_service.list_logs(
        db, page=page, page_size=page_size,
        action=action, resource_type=resource_type, actor=actor,
    )
    return AuditLogPage(
        items=[AuditLogRead.model_validate(r) for r in rows],
        total=total, page=page, page_size=page_size,
    )
