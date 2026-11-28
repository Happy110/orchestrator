"""Credential vault — encrypted storage for service credentials."""

from typing import List, Optional

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.exceptions import ConflictError, NotFoundError
from app.models.credential import Credential, CredentialType
from app.schemas.credential import CredentialCreate, CredentialRead, CredentialReveal, CredentialUpdate
from app.utils.encryption import decrypt_value, encrypt_value
from app.utils.logging import get_logger

logger = get_logger(__name__)


def to_read(credential: Credential) -> CredentialRead:
    return CredentialRead.model_validate(credential)


def to_reveal(credential: Credential) -> CredentialReveal:
    try:
        plaintext = decrypt_value(credential.value)
    except Exception:
        plaintext = "*** decryption failed ***"
    data = CredentialRead.model_validate(credential).model_dump()
    data["value"] = plaintext
    return CredentialReveal(**data)


def list_credentials(
    db: Session,
    *,
    search: Optional[str] = None,
    service: Optional[str] = None,
    cred_type: Optional[CredentialType] = None,
) -> List[Credential]:
    q = select(Credential)
    filters = []
    if search:
        like = f"%{search}%"
        filters.append(or_(Credential.name.ilike(like), Credential.service.ilike(like)))
    if service:
        filters.append(Credential.service == service)
    if cred_type:
        filters.append(Credential.cred_type == cred_type)
    if filters:
        q = q.where(and_(*filters))
    q = q.order_by(Credential.service, Credential.name)
    return list(db.execute(q).scalars().all())


def get_credential(db: Session, credential_id: int) -> Credential:
    obj = db.get(Credential, credential_id)
    if obj is None:
        raise NotFoundError(f"Credential {credential_id} not found")
    return obj


def create_credential(db: Session, payload: CredentialCreate) -> Credential:
    existing = db.execute(
        select(Credential).where(
            and_(Credential.name == payload.name, Credential.service == payload.service)
        )
    ).scalar_one_or_none()
    if existing:
        raise ConflictError(f"Credential '{payload.name}' for service '{payload.service}' already exists")

    encrypted = encrypt_value(payload.value)
    credential = Credential(
        name=payload.name,
        service=payload.service,
        cred_type=payload.cred_type,
        value=encrypted,
        description=payload.description,
        username=payload.username,
        tags=payload.tags,
    )
    db.add(credential)
    db.commit()
    db.refresh(credential)
    logger.info("Credential created", extra={"credential_id": credential.id, "service": credential.service})
    return credential


def update_credential(db: Session, credential_id: int, payload: CredentialUpdate) -> Credential:
    credential = get_credential(db, credential_id)

    if payload.name is not None:
        credential.name = payload.name
    if payload.service is not None:
        credential.service = payload.service
    if payload.cred_type is not None:
        credential.cred_type = payload.cred_type
    if payload.value is not None:
        credential.value = encrypt_value(payload.value)
    if payload.description is not None:
        credential.description = payload.description
    if payload.username is not None:
        credential.username = payload.username
    if payload.tags is not None:
        credential.tags = payload.tags

    db.commit()
    db.refresh(credential)
    return credential


def delete_credential(db: Session, credential_id: int) -> None:
    credential = get_credential(db, credential_id)
    db.delete(credential)
    db.commit()


def bulk_delete_credentials(db: Session, ids: List[int]) -> int:
    count = 0
    for cid in ids:
        obj = db.get(Credential, cid)
        if obj:
            db.delete(obj)
            count += 1
    db.commit()
    return count
