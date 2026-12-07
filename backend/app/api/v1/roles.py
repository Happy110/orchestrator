"""Role management endpoints (admin only)."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.role import Role
from app.models.user import User
from app.schemas.role import RoleCreate, RoleList, RoleRead, RoleUpdate
from app.utils.dependencies import require_admin, get_current_user

router = APIRouter()


def _assert_system_roles_permission(user: User, db: Session) -> None:
    """Raise 403 unless user is admin or has system_roles.edit permission."""
    if user.role == "admin":
        return
    role_obj = db.query(Role).filter(Role.name == user.role).first()
    if role_obj is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not permitted to manage system roles")
    perms = (role_obj.permissions or {}).get("system_roles", {})
    if not perms.get("edit", False):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not permitted to manage system roles")


@router.get("", response_model=RoleList)
def list_roles(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> RoleList:
    q = db.query(Role)
    total = q.count()
    items = q.offset(skip).limit(limit).all()
    return RoleList(items=items, total=total)


@router.get("/all", response_model=list[RoleRead])
def all_roles(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[Role]:
    return db.query(Role).all()


@router.post("", response_model=RoleRead, status_code=status.HTTP_201_CREATED)
def create_role(
    body: RoleCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> Role:
    if db.query(Role).filter(Role.name == body.name).first():
        raise HTTPException(status_code=409, detail="Role name already exists")
    if body.is_system:
        _assert_system_roles_permission(current_user, db)
    role = Role(
        name=body.name,
        description=body.description,
        is_system=body.is_system,
        permissions=body.permissions,
    )
    db.add(role)
    db.commit()
    db.refresh(role)
    return role


@router.get("/{role_id}", response_model=RoleRead)
def get_role(
    role_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> Role:
    role = db.query(Role).filter(Role.id == role_id).first()
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    return role


@router.patch("/{role_id}", response_model=RoleRead)
def update_role(
    role_id: int,
    body: RoleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> Role:
    role = db.query(Role).filter(Role.id == role_id).first()
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    # Promote to system role only if permitted
    if body.is_system is True and not role.is_system:
        _assert_system_roles_permission(current_user, db)
    data = body.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(role, k, v)
    db.commit()
    db.refresh(role)
    return role


@router.delete("/{role_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_role(
    role_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> None:
    role = db.query(Role).filter(Role.id == role_id).first()
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    if role.is_system:
        raise HTTPException(status_code=403, detail="System roles cannot be deleted")
    db.delete(role)
    db.commit()
