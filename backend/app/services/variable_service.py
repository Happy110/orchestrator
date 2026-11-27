"""Variable management, encryption of secrets and resolution for job runs."""

import json
from typing import Dict, List, Optional, Tuple

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.api.v1.sse import event_manager
from app.exceptions import ConflictError, NotFoundError, ValidationError
from app.models.variable import Variable, VariableScope, VariableType
from app.schemas.variable import VariableCreate, VariableRead, VariableUpdate
from app.utils.encryption import EncryptionError, decrypt_value, encrypt_value, mask_secret
from app.utils.logging import get_logger

logger = get_logger(__name__)

TRUE_VALUES = {"true", "1", "yes", "y", "on"}
FALSE_VALUES = {"false", "0", "no", "n", "off"}


def normalize_value(var_type: VariableType, value: Optional[str]) -> str:
    """Validate a value against its declared type and return its canonical text form."""
    text = "" if value is None else str(value)
    if var_type == VariableType.INTEGER:
        try:
            return str(int(text.strip()))
        except ValueError as exc:
            raise ValidationError(f"'{text}' is not a valid integer") from exc
    if var_type == VariableType.BOOLEAN:
        lowered = text.strip().lower()
        if lowered in TRUE_VALUES:
            return "true"
        if lowered in FALSE_VALUES:
            return "false"
        raise ValidationError("Boolean variables accept true/false, yes/no, on/off or 1/0")
    if var_type == VariableType.JSON:
        try:
            json.loads(text)
        except json.JSONDecodeError as exc:
            raise ValidationError(f"Invalid JSON value: {exc.msg} (line {exc.lineno}, column {exc.colno})") from exc
        return text
    return text


def _event_payload(variable: Variable) -> Dict[str, object]:
    return {
        "id": variable.id,
        "name": variable.name,
        "scope": variable.scope.value,
        "project": variable.project,
    }


def to_read(variable: Variable) -> VariableRead:
    read = VariableRead.model_validate(variable)
    if variable.is_encrypted or variable.var_type == VariableType.SECRET:
        read.value = mask_secret(variable.value)
    return read


def get_plain_value(variable: Variable) -> str:
    if variable.is_encrypted:
        return decrypt_value(variable.value)
    return variable.value


def list_variables(
    db: Session,
    *,
    search: Optional[str] = None,
    scope: Optional[VariableScope] = None,
    var_type: Optional[VariableType] = None,
    project: Optional[str] = None,
) -> List[Variable]:
    query = select(Variable)
    if search and search.strip():
        escaped = search.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = f"%{escaped}%"
        query = query.where(
            or_(
                func.lower(Variable.name).like(pattern, escape="\\"),
                func.lower(func.coalesce(Variable.description, "")).like(pattern, escape="\\"),
                func.lower(func.coalesce(Variable.project, "")).like(pattern, escape="\\"),
            )
        )
    if scope is not None:
        query = query.where(Variable.scope == scope)
    if var_type is not None:
        query = query.where(Variable.var_type == var_type)
    if project:
        query = query.where(Variable.project == project)
    query = query.order_by(Variable.scope, Variable.project, Variable.name)
    return list(db.scalars(query))


def get_variable(db: Session, variable_id: int) -> Variable:
    variable = db.get(Variable, variable_id)
    if variable is None:
        raise NotFoundError(f"Variable {variable_id} not found")
    return variable


def _ensure_unique(
    db: Session,
    name: str,
    scope: VariableScope,
    project: Optional[str],
    exclude_id: Optional[int] = None,
) -> None:
    query = select(Variable.id).where(Variable.name == name, Variable.scope == scope)
    query = query.where(Variable.project == project if project else Variable.project.is_(None))
    if exclude_id is not None:
        query = query.where(Variable.id != exclude_id)
    if db.scalar(query) is not None:
        where = f"project '{project}'" if project else "global scope"
        raise ConflictError(f"A variable named '{name}' already exists in {where}")


def create_variable(db: Session, data: VariableCreate) -> Variable:
    project = data.project if data.scope == VariableScope.PROJECT else None
    _ensure_unique(db, data.name, data.scope, project)
    plain = normalize_value(data.var_type, data.value)
    is_secret = data.var_type == VariableType.SECRET
    variable = Variable(
        name=data.name,
        value=encrypt_value(plain) if is_secret else plain,
        var_type=data.var_type,
        scope=data.scope,
        project=project,
        description=data.description,
        is_encrypted=is_secret,
    )
    db.add(variable)
    db.commit()
    db.refresh(variable)
    event_manager.broadcast("variable.created", _event_payload(variable))
    logger.info("Variable created", extra={"variable_id": variable.id, "variable": variable.name})
    return variable


def update_variable(db: Session, variable_id: int, data: VariableUpdate) -> Variable:
    variable = get_variable(db, variable_id)
    updates = data.model_dump(exclude_unset=True)

    new_type: VariableType = updates.get("var_type") or variable.var_type
    new_scope: VariableScope = updates.get("scope") or variable.scope
    new_project = updates["project"] if "project" in updates else variable.project
    if new_scope == VariableScope.GLOBAL:
        new_project = None
    elif not new_project:
        raise ValidationError("'project' is required for project scoped variables")
    new_name: str = updates.get("name") or variable.name

    _ensure_unique(db, new_name, new_scope, new_project, exclude_id=variable.id)

    new_value = updates.get("value")
    was_secret = variable.is_encrypted or variable.var_type == VariableType.SECRET
    if new_value is not None:
        plain = normalize_value(new_type, new_value)
    else:
        if was_secret and new_type != VariableType.SECRET:
            raise ValidationError(
                "Provide a new value when converting a secret into a non-secret variable"
            )
        try:
            plain = get_plain_value(variable)
        except EncryptionError as exc:
            raise ValidationError(str(exc)) from exc
        if new_type != variable.var_type:
            plain = normalize_value(new_type, plain)

    is_secret = new_type == VariableType.SECRET
    variable.name = new_name
    variable.var_type = new_type
    variable.scope = new_scope
    variable.project = new_project
    variable.value = encrypt_value(plain) if is_secret else plain
    variable.is_encrypted = is_secret
    if "description" in updates:
        variable.description = updates["description"]

    db.commit()
    db.refresh(variable)
    event_manager.broadcast("variable.updated", _event_payload(variable))
    return variable


def delete_variable(db: Session, variable_id: int) -> None:
    variable = get_variable(db, variable_id)
    payload = _event_payload(variable)
    db.delete(variable)
    db.commit()
    event_manager.broadcast("variable.deleted", payload)


def resolve_variables(db: Session, project: Optional[str]) -> Tuple[Dict[str, str], List[str]]:
    """Variables visible to a job: globals, overridden by the job's project variables.

    Returns ``(values, secret_values)``; secret values are used to mask job output.
    """
    condition = Variable.scope == VariableScope.GLOBAL
    if project:
        condition = or_(
            condition,
            and_(Variable.scope == VariableScope.PROJECT, Variable.project == project),
        )
    rows = list(db.scalars(select(Variable).where(condition)))
    rows.sort(key=lambda var: 0 if var.scope == VariableScope.GLOBAL else 1)

    values: Dict[str, str] = {}
    secrets: List[str] = []
    for variable in rows:
        try:
            plain = get_plain_value(variable)
        except EncryptionError:
            logger.error(
                "Skipping variable that cannot be decrypted",
                extra={"variable_id": variable.id, "variable": variable.name},
            )
            continue
        values[variable.name] = plain
        if variable.is_encrypted or variable.var_type == VariableType.SECRET:
            secrets.append(plain)
    return values, secrets
