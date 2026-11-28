"""Variable endpoints. Secret values are never returned by the API."""

from typing import Dict, List, Optional

from fastapi import APIRouter, Body, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.variable import VariableScope, VariableType
from app.schemas.variable import VariableCreate, VariableRead, VariableUpdate
from app.services import variable_service

router = APIRouter()


@router.get("", response_model=List[VariableRead], summary="List variables")
def list_variables(
    search: Optional[str] = Query(None, max_length=200),
    scope: Optional[VariableScope] = Query(None),
    var_type: Optional[VariableType] = Query(None),
    project: Optional[str] = Query(None, max_length=100),
    db: Session = Depends(get_db),
) -> List[VariableRead]:
    variables = variable_service.list_variables(
        db, search=search, scope=scope, var_type=var_type, project=project
    )
    return [variable_service.to_read(variable) for variable in variables]


@router.post("", response_model=VariableRead, status_code=status.HTTP_201_CREATED, summary="Create a variable")
def create_variable(payload: VariableCreate, db: Session = Depends(get_db)) -> VariableRead:
    return variable_service.to_read(variable_service.create_variable(db, payload))


@router.get("/{variable_id}", response_model=VariableRead, summary="Get a variable")
def get_variable(variable_id: int, db: Session = Depends(get_db)) -> VariableRead:
    return variable_service.to_read(variable_service.get_variable(db, variable_id))


@router.put("/{variable_id}", response_model=VariableRead, summary="Update a variable")
def update_variable(variable_id: int, payload: VariableUpdate, db: Session = Depends(get_db)) -> VariableRead:
    return variable_service.to_read(variable_service.update_variable(db, variable_id, payload))


@router.delete(
    "/{variable_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Delete a variable",
)
def delete_variable(variable_id: int, db: Session = Depends(get_db)) -> Response:
    variable_service.delete_variable(db, variable_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete(
    "",
    status_code=status.HTTP_200_OK,
    summary="Bulk delete variables",
)
def bulk_delete_variables(
    ids: List[int] = Body(..., description="List of variable IDs to delete"),
    db: Session = Depends(get_db),
) -> Dict[str, int]:
    from app.models.variable import Variable
    count = 0
    for vid in ids:
        obj = db.get(Variable, vid)
        if obj:
            db.delete(obj)
            count += 1
    db.commit()
    return {"deleted": count}
