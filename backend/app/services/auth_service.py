"""Authentication helpers: password hashing, JWT, admin seeding."""

from datetime import datetime, timedelta, timezone
from typing import Optional

from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from app.config import settings
from app.models.user import User

_pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24


def hash_password(password: str) -> str:
    return _pwd_ctx.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    return _pwd_ctx.verify(plain, hashed)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS))
    to_encode["exp"] = expire
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> Optional[dict]:
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        return None


def authenticate_user(db: Session, username: str, password: str) -> Optional[User]:
    user = db.query(User).filter(User.username == username).first()
    if not user or not verify_password(password, user.hashed_password):
        return None
    return user


def seed_default_roles(db: Session) -> None:
    """Ensure the built-in system roles (admin, operator, viewer) exist in the DB."""
    from app.models.role import (
        DEFAULT_PERMISSIONS,
        OPERATOR_PERMISSIONS,
        VIEWER_PERMISSIONS,
        Role,
    )

    system_roles = [
        {
            "name": "admin",
            "description": "Full access to all resources. Bypasses all permission checks.",
            "permissions": DEFAULT_PERMISSIONS,
        },
        {
            "name": "operator",
            "description": "Can read and edit most resources; cannot manage users or settings.",
            "permissions": OPERATOR_PERMISSIONS,
        },
        {
            "name": "viewer",
            "description": "Read-only access to all resources.",
            "permissions": VIEWER_PERMISSIONS,
        },
    ]

    for spec in system_roles:
        existing = db.query(Role).filter(Role.name == spec["name"]).first()
        if existing:
            existing.is_system = True
        else:
            db.add(Role(
                name=spec["name"],
                description=spec["description"],
                is_system=True,
                permissions=spec["permissions"],
            ))
    db.commit()


def seed_admin(db: Session) -> None:
    """Create a default admin user if no users exist."""
    if db.query(User).count() > 0:
        return
    admin = User(
        username="admin",
        email="admin@localhost",
        full_name="Administrator",
        hashed_password=hash_password("admin123"),
        role="admin",
        is_active=True,
    )
    db.add(admin)
    db.commit()
