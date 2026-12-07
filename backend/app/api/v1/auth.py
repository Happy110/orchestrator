"""Auth endpoints: login, current user, permissions."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.auth import LoginRequest, TokenResponse
from app.schemas.user import UserRead
from app.services.auth_service import authenticate_user, create_access_token
from app.utils.dependencies import get_current_user

router = APIRouter()


@router.post("/login", response_model=TokenResponse, summary="Login")
def login(body: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = authenticate_user(db, body.username, body.password)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account disabled")
    token = create_access_token({"sub": str(user.id)})
    return TokenResponse(
        access_token=token,
        user_id=user.id,
        username=user.username,
        role=user.role,
        full_name=user.full_name,
    )


@router.get("/me", response_model=UserRead, summary="Current user")
def me(current_user: User = Depends(get_current_user)) -> User:
    return current_user


@router.get("/permissions", summary="Current user's role permissions")
def my_permissions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    from app.models.role import Role, DEFAULT_PERMISSIONS, VIEWER_PERMISSIONS
    role_obj = db.query(Role).filter(Role.name == current_user.role).first()
    if role_obj:
        return role_obj.permissions or {}
    if current_user.role == "admin":
        return DEFAULT_PERMISSIONS
    return VIEWER_PERMISSIONS
