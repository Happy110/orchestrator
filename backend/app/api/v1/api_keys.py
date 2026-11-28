"""API Key management endpoints."""

from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.api_key import ApiKey

router = APIRouter()


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class ApiKeyCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = Field(None, max_length=1000)
    permissions: str = Field("jobs:run,jobs:read", max_length=500)
    expires_at: Optional[str] = None


class ApiKeyRead(BaseModel):
    id: int
    name: str
    key_prefix: str
    description: Optional[str] = None
    is_active: bool
    permissions: str
    last_used_at: Optional[str] = None
    expires_at: Optional[str] = None
    created_at: str

    class Config:
        from_attributes = True


class ApiKeyCreated(ApiKeyRead):
    raw_key: str  # returned ONCE at creation


@router.get("", response_model=List[ApiKeyRead])
def list_keys(db: Session = Depends(get_db)) -> List[ApiKeyRead]:
    rows = db.scalars(select(ApiKey).order_by(ApiKey.id.desc())).all()
    return [ApiKeyRead.model_validate(r) for r in rows]


@router.post("", response_model=ApiKeyCreated, status_code=status.HTTP_201_CREATED)
def create_key(body: ApiKeyCreate, db: Session = Depends(get_db)) -> ApiKeyCreated:
    raw, prefix, digest = ApiKey.generate()
    now = _now()
    key = ApiKey(
        name=body.name,
        key_prefix=prefix,
        key_hash=digest,
        description=body.description,
        permissions=body.permissions,
        expires_at=body.expires_at,
        created_at=now,
        updated_at=now,
    )
    db.add(key)
    db.commit()
    db.refresh(key)
    result = ApiKeyCreated.model_validate(key)
    result.raw_key = raw
    return result


@router.patch("/{key_id}/toggle", response_model=ApiKeyRead)
def toggle_key(key_id: int, db: Session = Depends(get_db)) -> ApiKeyRead:
    key = db.get(ApiKey, key_id)
    if not key:
        raise HTTPException(status_code=404, detail="API key not found")
    key.is_active = not key.is_active
    key.updated_at = _now()
    db.commit()
    db.refresh(key)
    return ApiKeyRead.model_validate(key)


@router.delete("/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_key(key_id: int, db: Session = Depends(get_db)) -> None:
    key = db.get(ApiKey, key_id)
    if not key:
        raise HTTPException(status_code=404, detail="API key not found")
    db.delete(key)
    db.commit()
