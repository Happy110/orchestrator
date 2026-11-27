"""Variable model - global or project scoped values injected into job runs."""

import enum
from typing import Optional

from sqlalchemy import Boolean, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.mixins import TimestampMixin, enum_type


class VariableType(str, enum.Enum):
    STRING = "string"
    INTEGER = "integer"
    BOOLEAN = "boolean"
    JSON = "json"
    SECRET = "secret"


class VariableScope(str, enum.Enum):
    GLOBAL = "global"
    PROJECT = "project"


class Variable(TimestampMixin, Base):
    __tablename__ = "variables"
    __table_args__ = (
        UniqueConstraint("name", "scope", "project", name="uq_variables_name_scope_project"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    # Plain text, or a Fernet token when is_encrypted is true.
    value: Mapped[str] = mapped_column(Text, nullable=False, default="")
    var_type: Mapped[VariableType] = mapped_column(
        enum_type(VariableType, "variable_type"), nullable=False, default=VariableType.STRING
    )
    scope: Mapped[VariableScope] = mapped_column(
        enum_type(VariableScope, "variable_scope"),
        nullable=False,
        default=VariableScope.GLOBAL,
        index=True,
    )
    project: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_encrypted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Variable id={self.id} name={self.name!r} scope={self.scope}>"
