"""Centralized application configuration.

All settings are read from environment variables (or a ``backend/.env`` file).
Relative filesystem paths (SQLite database, venv and workspace directories) are
resolved against the ``backend`` directory so the application behaves the same
regardless of the current working directory.
"""

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, List, Optional, Union

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app import __version__

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_SECRET_KEY = "change-me-in-production"


def _resolve_dir(value: str) -> Path:
    path = Path(value).expanduser()
    if not path.is_absolute():
        path = BASE_DIR / path
    return path.resolve()


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # --- General -----------------------------------------------------------
    PROJECT_NAME: str = "Job Orchestrator"
    VERSION: str = __version__
    DEBUG: bool = True
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "text"  # "text" or "json"

    # --- Database ------------------------------------------------------------
    DATABASE_URL: str = "sqlite:///./orchestrator.db"
    AUTO_MIGRATE: bool = True

    # --- Security ------------------------------------------------------------
    SECRET_KEY: str = DEFAULT_SECRET_KEY
    # Optional comma separated list of Fernet keys. The first key encrypts,
    # all keys (plus the key derived from SECRET_KEY) can decrypt.
    ENCRYPTION_KEY: Optional[str] = None

    # --- Scheduler / execution ----------------------------------------------
    SCHEDULER_ENABLED: bool = True
    SCHEDULER_MAX_WORKERS: int = 10
    EXECUTION_TIMEOUT: int = 3600
    EXECUTION_RETENTION_DAYS: int = 30
    MAX_OUTPUT_CHARS: int = 1_000_000

    # --- Runners ---------------------------------------------------------------
    VENV_BASE_DIR: str = "./venvs"
    WORKSPACE_DIR: str = "./workspace"
    SHELL_EXECUTABLE: Optional[str] = None
    POWERSHELL_EXECUTABLE: Optional[str] = None

    # --- API -------------------------------------------------------------------
    API_V1_PREFIX: str = "/api/v1"
    CORS_ORIGINS: Union[List[str], str] = ["http://localhost:5173"]
    SSE_HEARTBEAT_SECONDS: int = 15

    # --- Frontend (single-process production mode) -----------------------------
    # When enabled and the built frontend exists, FastAPI serves it at "/".
    SERVE_FRONTEND: bool = True
    FRONTEND_DIST_DIR: str = "../frontend/dist"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _parse_cors_origins(cls, value: Any) -> Any:
        """Accept a JSON list or a comma separated string."""
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return []
            if stripped.startswith("["):
                return json.loads(stripped)
            return [origin.strip() for origin in stripped.split(",") if origin.strip()]
        return value

    @field_validator("LOG_LEVEL", mode="before")
    @classmethod
    def _normalize_log_level(cls, value: Any) -> Any:
        return str(value).strip().upper() if value is not None else "INFO"

    @field_validator("LOG_FORMAT", mode="before")
    @classmethod
    def _normalize_log_format(cls, value: Any) -> Any:
        fmt = str(value).strip().lower() if value is not None else "text"
        return fmt if fmt in {"text", "json"} else "text"

    @field_validator("SCHEDULER_MAX_WORKERS")
    @classmethod
    def _validate_workers(cls, value: int) -> int:
        return max(1, value)

    # --- Derived values ----------------------------------------------------------
    @property
    def database_url(self) -> str:
        """DATABASE_URL normalized for SQLAlchemy.

        * ``postgres://`` is rewritten to ``postgresql://``
        * relative SQLite paths are resolved against the backend directory
        """
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://"):]
        prefix = "sqlite:///"
        if url.startswith(prefix) and ":memory:" not in url:
            path_part, sep, query = url[len(prefix):].partition("?")
            if path_part and not path_part.startswith("/"):
                path = Path(path_part)
                if not path.is_absolute():
                    path = (BASE_DIR / path).resolve()
                url = f"{prefix}{path.as_posix()}{sep}{query}"
        return url

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    @property
    def cors_origins(self) -> List[str]:
        if isinstance(self.CORS_ORIGINS, str):
            return [self.CORS_ORIGINS] if self.CORS_ORIGINS else []
        return list(self.CORS_ORIGINS)

    @property
    def venv_base_path(self) -> Path:
        return _resolve_dir(self.VENV_BASE_DIR)

    @property
    def workspace_path(self) -> Path:
        return _resolve_dir(self.WORKSPACE_DIR)

    @property
    def frontend_dist_path(self) -> Path:
        return _resolve_dir(self.FRONTEND_DIST_DIR)

    @property
    def uses_default_secret(self) -> bool:
        return self.SECRET_KEY == DEFAULT_SECRET_KEY


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
