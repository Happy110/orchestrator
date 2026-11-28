"""Centralized application configuration.

Priority order (highest wins):
  1. Environment variables
  2. backend/.env file
  3. orchestrator.yaml (project root)
  4. Built-in defaults

All settings flow from one of those sources — edit orchestrator.yaml for
local development, use environment variables for production/CI.
"""

import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any, List, Optional, Union

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app import __version__

BASE_DIR = Path(__file__).resolve().parent.parent  # backend/
PROJECT_ROOT = BASE_DIR.parent                      # project root

DEFAULT_SECRET_KEY = "change-me-in-production"


# ---------------------------------------------------------------------------
# YAML config loader  (runs once, before pydantic-settings)
# ---------------------------------------------------------------------------

def _load_yaml_config() -> None:
    """Load orchestrator.yaml → os.environ (env vars already set take precedence)."""
    yaml_path = PROJECT_ROOT / "orchestrator.yaml"
    if not yaml_path.is_file():
        return
    try:
        import yaml
        with open(yaml_path, encoding="utf-8") as fh:
            data = yaml.safe_load(fh) or {}
    except Exception as exc:  # noqa: BLE001
        print(f"[config] WARNING: could not parse orchestrator.yaml: {exc}")
        return

    # Mapping: (yaml_section, yaml_key) -> ENV_VAR_NAME
    _MAPPING: list[tuple[tuple[str, str], str]] = [
        # server
        (("server", "host"),           "SERVER_HOST"),
        (("server", "port"),           "SERVER_PORT"),
        (("server", "reload"),         "SERVER_RELOAD"),
        (("server", "workers"),        "SERVER_WORKERS"),
        # database
        (("database", "url"),          "DATABASE_URL"),
        (("database", "pool_size"),    "DB_POOL_SIZE"),
        (("database", "max_overflow"), "DB_MAX_OVERFLOW"),
        (("database", "echo"),         "DB_ECHO"),
        # scheduler
        (("scheduler", "max_workers"), "SCHEDULER_MAX_WORKERS"),
        (("scheduler", "timezone"),    "SCHEDULER_TIMEZONE"),
        (("scheduler", "enabled"),     "SCHEDULER_ENABLED"),
        # execution
        (("execution", "timeout"),           "EXECUTION_TIMEOUT"),
        (("execution", "max_output_chars"),  "MAX_OUTPUT_CHARS"),
        (("execution", "retry_delay"),       "DEFAULT_RETRY_DELAY"),
        (("execution", "retention_days"),    "EXECUTION_RETENTION_DAYS"),
        # security
        (("security", "secret_key"),      "SECRET_KEY"),
        (("security", "encryption_key"),  "ENCRYPTION_KEY"),
        (("security", "cors_origins"),    "CORS_ORIGINS"),
        # logging
        (("logging", "level"),  "LOG_LEVEL"),
        (("logging", "format"), "LOG_FORMAT"),
        (("logging", "file"),   "LOG_FILE"),
        # monitoring
        (("monitoring", "metrics_interval"), "MONITORING_METRICS_INTERVAL"),
        (("monitoring", "disk_path"),        "MONITORING_DISK_PATH"),
        # credentials
        (("credentials", "max_per_service"), "CREDENTIALS_MAX_PER_SERVICE"),
        # frontend
        (("frontend", "serve"),   "SERVE_FRONTEND"),
        (("frontend", "dist_dir"), "FRONTEND_DIST_DIR"),
        # runners
        (("runners", "workspace_dir"),        "WORKSPACE_DIR"),
        (("runners", "venv_base_dir"),        "VENV_BASE_DIR"),
        (("runners", "shell_executable"),     "SHELL_EXECUTABLE"),
        (("runners", "powershell_executable"), "POWERSHELL_EXECUTABLE"),
    ]

    for (section, key), env_name in _MAPPING:
        if os.environ.get(env_name):
            continue  # already set — env var wins
        section_data = data.get(section)
        if not isinstance(section_data, dict):
            continue
        value = section_data.get(key)
        if value is None:
            continue
        # Skip empty strings for optional values
        if isinstance(value, str) and value.strip() == "":
            continue
        os.environ[env_name] = str(value)


# Run before Settings class is instantiated
_load_yaml_config()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _resolve_dir(value: str) -> Path:
    path = Path(value).expanduser()
    if not path.is_absolute():
        path = BASE_DIR / path
    return path.resolve()


# ---------------------------------------------------------------------------
# Settings model
# ---------------------------------------------------------------------------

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
    DEBUG: bool = False
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "text"   # "text" or "json"
    LOG_FILE: str = ""         # empty = stdout only

    # --- Server (read by start scripts / launcher) -------------------------
    SERVER_HOST: str = "127.0.0.1"
    SERVER_PORT: int = 8000
    SERVER_RELOAD: bool = False
    SERVER_WORKERS: int = 1

    # --- Database ----------------------------------------------------------
    DATABASE_URL: str = "sqlite:///./orchestrator.db"
    AUTO_MIGRATE: bool = True
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 10
    DB_ECHO: bool = False      # log all SQL

    # --- Security ----------------------------------------------------------
    SECRET_KEY: str = DEFAULT_SECRET_KEY
    ENCRYPTION_KEY: Optional[str] = None

    # --- Scheduler / execution ---------------------------------------------
    SCHEDULER_ENABLED: bool = True
    SCHEDULER_MAX_WORKERS: int = 4
    SCHEDULER_TIMEZONE: str = "UTC"
    EXECUTION_TIMEOUT: int = 3600
    EXECUTION_RETENTION_DAYS: int = 30
    DEFAULT_RETRY_DELAY: int = 60
    MAX_OUTPUT_CHARS: int = 1_000_000

    # --- Runners -----------------------------------------------------------
    VENV_BASE_DIR: str = "./venvs"
    WORKSPACE_DIR: str = "./workspace"
    SHELL_EXECUTABLE: Optional[str] = None
    POWERSHELL_EXECUTABLE: Optional[str] = None

    # --- API ---------------------------------------------------------------
    API_V1_PREFIX: str = "/api/v1"
    CORS_ORIGINS: Union[List[str], str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    SSE_HEARTBEAT_SECONDS: int = 15

    # --- Monitoring --------------------------------------------------------
    MONITORING_METRICS_INTERVAL: int = 5
    MONITORING_DISK_PATH: str = "/"

    # --- Credentials -------------------------------------------------------
    CREDENTIALS_MAX_PER_SERVICE: int = 50

    # --- Frontend (single-process production mode) -------------------------
    SERVE_FRONTEND: bool = True
    FRONTEND_DIST_DIR: str = "../frontend/dist"

    # -----------------------------------------------------------------------
    # Validators
    # -----------------------------------------------------------------------

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _parse_cors_origins(cls, value: Any) -> Any:
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return []
            if stripped.startswith("["):
                return json.loads(stripped)
            return [o.strip() for o in stripped.split(",") if o.strip()]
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

    # -----------------------------------------------------------------------
    # Derived properties
    # -----------------------------------------------------------------------

    @property
    def database_url(self) -> str:
        """DATABASE_URL normalized for SQLAlchemy.

        * ``postgres://`` → ``postgresql://``
        * relative SQLite paths resolved against backend/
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
