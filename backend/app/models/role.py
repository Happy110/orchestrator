"""Role ORM model with JSON permissions."""

from typing import Optional

from sqlalchemy import Boolean, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.mixins import JSONType, TimestampMixin

DEFAULT_PERMISSIONS = {
    "jobs":         {"read": True, "edit": True, "delete": True},
    "workflows":    {"read": True, "edit": True, "delete": True},
    "executions":   {"read": True, "edit": True, "delete": True},
    "variables":    {"read": True, "edit": True, "delete": True},
    "schedules":    {"read": True, "edit": True, "delete": True},
    "users":        {"read": True, "edit": True, "delete": True},
    "settings":     {"read": True, "edit": True, "delete": False},
    "system_roles": {"read": True, "edit": True, "delete": False},
}

VIEWER_PERMISSIONS = {
    "jobs":         {"read": True, "edit": False, "delete": False},
    "workflows":    {"read": True, "edit": False, "delete": False},
    "executions":   {"read": True, "edit": False, "delete": False},
    "variables":    {"read": True, "edit": False, "delete": False},
    "schedules":    {"read": True, "edit": False, "delete": False},
    "users":        {"read": True, "edit": False, "delete": False},
    "settings":     {"read": True, "edit": False, "delete": False},
    "system_roles": {"read": True, "edit": False, "delete": False},
}

OPERATOR_PERMISSIONS = {
    "jobs":         {"read": True, "edit": True, "delete": True},
    "workflows":    {"read": True, "edit": True, "delete": True},
    "executions":   {"read": True, "edit": True, "delete": False},
    "variables":    {"read": True, "edit": True, "delete": True},
    "schedules":    {"read": True, "edit": True, "delete": True},
    "users":        {"read": True, "edit": False, "delete": False},
    "settings":     {"read": True, "edit": False, "delete": False},
    "system_roles": {"read": True, "edit": False, "delete": False},
}


class Role(TimestampMixin, Base):
    __tablename__ = "roles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    is_system: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    permissions: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
