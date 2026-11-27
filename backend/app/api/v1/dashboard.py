"""Dashboard statistics and system information endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.dashboard import DashboardStats, SystemInfo
from app.services import dashboard_service

router = APIRouter()


@router.get("/dashboard/stats", response_model=DashboardStats, summary="Dashboard statistics")
def get_dashboard_stats(db: Session = Depends(get_db)) -> DashboardStats:
    return dashboard_service.get_stats(db)


@router.get("/system/info", response_model=SystemInfo, summary="Host, scheduler and runner information")
def get_system_info(db: Session = Depends(get_db)) -> SystemInfo:
    return dashboard_service.get_system_info(db)
