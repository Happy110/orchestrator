"""Credential model — encrypted key/value secrets stored in the vault."""

import enum
from typing import Optional

from sqlalchemy import Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.mixins import TimestampMixin, enum_type


class CredentialType(str, enum.Enum):
    PASSWORD = "password"
    API_KEY = "api_key"
    TOKEN = "token"
    SSH_KEY = "ssh_key"
    CERTIFICATE = "certificate"
    OTHER = "other"


class Credential(TimestampMixin, Base):
    __tablename__ = "credentials"
    __table_args__ = (
        UniqueConstraint("name", "service", name="uq_credentials_name_service"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    service: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    cred_type: Mapped[CredentialType] = mapped_column(
        enum_type(CredentialType, "credential_type"), nullable=False, default=CredentialType.OTHER
    )
    # Fernet-encrypted value — never plaintext.
    value: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    username: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    tags: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Credential id={self.id} name={self.name!r} service={self.service!r}>"
