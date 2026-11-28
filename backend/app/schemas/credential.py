"""Credential schemas."""

from typing import Optional

from pydantic import BaseModel, Field

from app.models.credential import CredentialType
from app.schemas.common import ORMModel, UTCDateTime


class CredentialCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    service: str = Field(..., min_length=1, max_length=100)
    cred_type: CredentialType = CredentialType.OTHER
    value: str = Field(..., min_length=1, max_length=100_000)
    description: Optional[str] = Field(None, max_length=5000)
    username: Optional[str] = Field(None, max_length=255)
    tags: Optional[str] = Field(None, max_length=500)


class CredentialUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    service: Optional[str] = Field(None, min_length=1, max_length=100)
    cred_type: Optional[CredentialType] = None
    # Omit / send null to keep the existing encrypted value.
    value: Optional[str] = Field(None, min_length=1, max_length=100_000)
    description: Optional[str] = Field(None, max_length=5000)
    username: Optional[str] = Field(None, max_length=255)
    tags: Optional[str] = Field(None, max_length=500)


class CredentialRead(ORMModel):
    id: int
    name: str
    service: str
    cred_type: CredentialType
    # Plaintext value is never included in list responses; only via explicit reveal.
    description: Optional[str] = None
    username: Optional[str] = None
    tags: Optional[str] = None
    created_at: UTCDateTime
    updated_at: UTCDateTime


class CredentialReveal(CredentialRead):
    """Extended read that includes the decrypted value (returned only by the reveal endpoint)."""
    value: str
