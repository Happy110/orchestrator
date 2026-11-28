"""Schedule endpoints."""

from typing import Dict, List, Optional

from fastapi import APIRouter, Body, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.engine.triggers import list_timezones
from app.schemas.schedule import (
    ScheduleCreate,
    SchedulePreviewRequest,
    SchedulePreviewResponse,
    ScheduleRead,
    ScheduleUpdate,
)
from app.services import schedule_service

router = APIRouter()


@router.get("", response_model=List[ScheduleRead], summary="List schedules")
def list_schedules(
    job_id: Optional[int] = Query(None),
    workflow_id: Optional[int] = Query(None),
    is_enabled: Optional[bool] = Query(None),
    db: Session = Depends(get_db),
) -> List[ScheduleRead]:
    schedules = schedule_service.list_schedules(
        db, job_id=job_id, workflow_id=workflow_id, is_enabled=is_enabled
    )
    return [schedule_service.to_read(schedule) for schedule in schedules]


@router.get("/timezones", response_model=List[str], summary="List supported timezones")
def get_timezones() -> List[str]:
    return list_timezones()


@router.post(
    "/preview",
    response_model=SchedulePreviewResponse,
    summary="Validate a trigger and preview its next run times",
)
def preview_schedule(payload: SchedulePreviewRequest) -> SchedulePreviewResponse:
    return schedule_service.preview(payload)


@router.post("", response_model=ScheduleRead, status_code=status.HTTP_201_CREATED, summary="Create a schedule")
def create_schedule(payload: ScheduleCreate, db: Session = Depends(get_db)) -> ScheduleRead:
    return schedule_service.to_read(schedule_service.create_schedule(db, payload))


@router.get("/{schedule_id}", response_model=ScheduleRead, summary="Get a schedule")
def get_schedule(schedule_id: int, db: Session = Depends(get_db)) -> ScheduleRead:
    return schedule_service.to_read(schedule_service.get_schedule(db, schedule_id))


@router.put("/{schedule_id}", response_model=ScheduleRead, summary="Update a schedule")
def update_schedule(schedule_id: int, payload: ScheduleUpdate, db: Session = Depends(get_db)) -> ScheduleRead:
    return schedule_service.to_read(schedule_service.update_schedule(db, schedule_id, payload))


@router.delete(
    "/{schedule_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Delete a schedule",
)
def delete_schedule(schedule_id: int, db: Session = Depends(get_db)) -> Response:
    schedule_service.delete_schedule(db, schedule_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{schedule_id}/enable", response_model=ScheduleRead, summary="Enable a schedule")
def enable_schedule(schedule_id: int, db: Session = Depends(get_db)) -> ScheduleRead:
    return schedule_service.to_read(schedule_service.enable_schedule(db, schedule_id))


@router.post("/{schedule_id}/disable", response_model=ScheduleRead, summary="Disable a schedule")
def disable_schedule(schedule_id: int, db: Session = Depends(get_db)) -> ScheduleRead:
    return schedule_service.to_read(schedule_service.disable_schedule(db, schedule_id))


@router.delete(
    "",
    status_code=status.HTTP_200_OK,
    summary="Bulk delete schedules",
)
def bulk_delete_schedules(
    ids: List[int] = Body(..., description="List of schedule IDs to delete"),
    db: Session = Depends(get_db),
) -> Dict[str, int]:
    from app.models.schedule import Schedule
    count = 0
    for sid in ids:
        obj = db.get(Schedule, sid)
        if obj:
            db.delete(obj)
            count += 1
    db.commit()
    return {"deleted": count}
