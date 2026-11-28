"""Credential vault endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Body, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.credential import CredentialType
from app.schemas.credential import CredentialCreate, CredentialRead, CredentialReveal, CredentialUpdate
from app.services import credential_service

router = APIRouter()


@router.get("", response_model=List[CredentialRead], summary="List credentials")
def list_credentials(
    search: Optional[str] = Query(None, max_length=200),
    service: Optional[str] = Query(None, max_length=100),
    cred_type: Optional[CredentialType] = Query(None),
    db: Session = Depends(get_db),
) -> List[CredentialRead]:
    credentials = credential_service.list_credentials(
        db, search=search, service=service, cred_type=cred_type
    )
    return [credential_service.to_read(c) for c in credentials]


@router.post("", response_model=CredentialRead, status_code=status.HTTP_201_CREATED, summary="Create a credential")
def create_credential(payload: CredentialCreate, db: Session = Depends(get_db)) -> CredentialRead:
    return credential_service.to_read(credential_service.create_credential(db, payload))


@router.get("/{credential_id}", response_model=CredentialRead, summary="Get a credential")
def get_credential(credential_id: int, db: Session = Depends(get_db)) -> CredentialRead:
    return credential_service.to_read(credential_service.get_credential(db, credential_id))


@router.get("/{credential_id}/reveal", response_model=CredentialReveal, summary="Reveal the decrypted credential value")
def reveal_credential(credential_id: int, db: Session = Depends(get_db)) -> CredentialReveal:
    return credential_service.to_reveal(credential_service.get_credential(db, credential_id))


@router.put("/{credential_id}", response_model=CredentialRead, summary="Update a credential")
def update_credential(
    credential_id: int, payload: CredentialUpdate, db: Session = Depends(get_db)
) -> CredentialRead:
    return credential_service.to_read(
        credential_service.update_credential(db, credential_id, payload)
    )


@router.delete(
    "/{credential_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Delete a credential",
)
def delete_credential(credential_id: int, db: Session = Depends(get_db)) -> Response:
    credential_service.delete_credential(db, credential_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete(
    "",
    status_code=status.HTTP_200_OK,
    summary="Bulk delete credentials",
)
def bulk_delete_credentials(
    ids: List[int] = Body(..., description="List of credential IDs to delete"),
    db: Session = Depends(get_db),
) -> dict:
    count = credential_service.bulk_delete_credentials(db, ids)
    return {"deleted": count}


@router.get("/services/list", response_model=List[str], summary="List distinct services")
def list_services(db: Session = Depends(get_db)) -> List[str]:
    from sqlalchemy import select, distinct
    from app.models.credential import Credential
    rows = db.execute(select(distinct(Credential.service)).order_by(Credential.service)).scalars().all()
    return list(rows)
