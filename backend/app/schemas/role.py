"""Role schemas."""

from typing import Any, Dict, Optional
from pydantic import BaseModel, ConfigDict


class RoleBase(BaseModel):
    name: str
    description: Optional[str] = None
    permissions: Dict[str, Any] = {}


class RoleCreate(RoleBase):
    is_system: bool = False


class RoleUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    permissions: Optional[Dict[str, Any]] = None
    is_system: Optional[bool] = None


class RoleRead(RoleBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    is_system: bool


class RoleList(BaseModel):
    items: list[RoleRead]
    total: int
