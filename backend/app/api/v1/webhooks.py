"""Webhook endpoints — trigger jobs via API key + job id."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.api_key import ApiKey
from app.models.job import Job
from app.services import audit_service

router = APIRouter()


def _resolve_key(raw: str, db: Session) -> ApiKey:
    digest = ApiKey.hash_key(raw)
    key = db.scalar(select(ApiKey).where(ApiKey.key_hash == digest, ApiKey.is_active == True))
    if not key:
        raise HTTPException(status_code=401, detail="Invalid or inactive API key")
    # Update last_used_at
    key.last_used_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    db.commit()
    return key


class WebhookResponse(BaseModel):
    execution_id: int
    job_id: int
    job_name: str
    status: str


@router.post("/trigger/{job_id}", response_model=WebhookResponse)
async def webhook_trigger(
    job_id: int,
    request: Request,
    db: Session = Depends(get_db),
) -> WebhookResponse:
    """Trigger a job via webhook. Pass API key in X-API-Key header or ?api_key= query param."""
    raw_key = (
        request.headers.get("X-API-Key")
        or request.query_params.get("api_key")
    )
    if not raw_key:
        raise HTTPException(status_code=401, detail="API key required (X-API-Key header or ?api_key=)")

    api_key = _resolve_key(raw_key, db)

    if "jobs:run" not in api_key.permissions and "admin" not in api_key.permissions:
        raise HTTPException(status_code=403, detail="API key lacks jobs:run permission")

    job = db.get(Job, job_id)
    if not job:
        raise HTTPException(status_code=404, detail=f"Job {job_id} not found")
    if not job.is_active:
        raise HTTPException(status_code=409, detail="Job is inactive")

    from app.engine.executor import execute_job
    from app.models.execution import TriggerType
    execution = await execute_job(job.id, db, TriggerType.MANUAL)

    audit_service.log(
        db,
        action="webhook.trigger",
        resource_type="job",
        resource_id=job.id,
        resource_name=job.name,
        actor=f"api_key:{api_key.name}",
        details={"execution_id": execution.id, "api_key_prefix": api_key.key_prefix},
        ip_address=request.client.host if request.client else None,
    )

    return WebhookResponse(
        execution_id=execution.id,
        job_id=job.id,
        job_name=job.name,
        status=execution.status.value,
    )
