"""API Key model for external integrations and webhook authentication."""

import hashlib
import secrets
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.mixins import TimestampMixin


class ApiKey(TimestampMixin, Base):
    __tablename__ = "api_keys"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    # First 8 chars of the raw key shown in UI for identification
    key_prefix: Mapped[str] = mapped_column(String(10), nullable=False)
    # SHA-256 hash of the full key — never store raw
    key_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    # Comma-separated permission scopes: jobs:run, jobs:read, webhooks, admin
    permissions: Mapped[str] = mapped_column(String(500), nullable=False, default="jobs:run,jobs:read")
    last_used_at: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    expires_at: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)

    @staticmethod
    def generate() -> tuple[str, str, str]:
        """Return (raw_key, prefix, hash). Store prefix + hash; return raw_key once."""
        raw = "orch_" + secrets.token_urlsafe(32)
        prefix = raw[:8]
        digest = hashlib.sha256(raw.encode()).hexdigest()
        return raw, prefix, digest

    @staticmethod
    def hash_key(raw: str) -> str:
        return hashlib.sha256(raw.encode()).hexdigest()

    def __repr__(self) -> str:  # pragma: no cover
        return f"<ApiKey id={self.id} name={self.name!r} prefix={self.key_prefix!r}>"
