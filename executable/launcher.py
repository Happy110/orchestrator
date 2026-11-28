"""
Orchestrator Platform — Single-process launcher.

This file is the entry point for the PyInstaller-bundled executable.
It:
  1. Patches sys.path so bundled packages resolve correctly.
  2. Reads orchestrator.yaml from the exe's directory (or the extracted bundle).
  3. Applies config to environment variables.
  4. Runs Alembic migrations.
  5. Starts uvicorn in-process (no child process needed).

Usage:
  orchestrator.exe               — starts with orchestrator.yaml in same directory
  orchestrator.exe --config /path/to/orchestrator.yaml
  orchestrator.exe --host 0.0.0.0 --port 9000
"""

import argparse
import os
import sys
from pathlib import Path

# ---------------------------------------------------------------------------
# Determine base directory (works both frozen and in development)
# ---------------------------------------------------------------------------
if getattr(sys, "frozen", False):
    # Running as PyInstaller bundle
    BASE = Path(sys.executable).parent
    # PyInstaller extracts to _MEIPASS; add it to path
    BUNDLE = Path(getattr(sys, "_MEIPASS", str(BASE)))
else:
    # Running as plain Python script (dev / testing)
    BASE = Path(__file__).resolve().parent.parent
    BUNDLE = BASE / "backend"

# Ensure backend app is importable
backend_src = BUNDLE / "backend"
if backend_src.is_dir():
    sys.path.insert(0, str(backend_src))
elif (BUNDLE / "app").is_dir():
    sys.path.insert(0, str(BUNDLE))


# ---------------------------------------------------------------------------
# CLI arguments (override orchestrator.yaml values)
# ---------------------------------------------------------------------------
def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Orchestrator Platform Launcher")
    p.add_argument("--config", default=None, help="Path to orchestrator.yaml")
    p.add_argument("--host", default=None, help="Bind host (overrides yaml)")
    p.add_argument("--port", type=int, default=None, help="Bind port (overrides yaml)")
    p.add_argument("--workers", type=int, default=None, help="Uvicorn workers")
    p.add_argument("--log-level", default=None, help="Log level (DEBUG/INFO/WARNING/ERROR)")
    return p.parse_args()


# ---------------------------------------------------------------------------
# YAML config loader
# ---------------------------------------------------------------------------
def load_yaml(config_path: Path) -> dict:
    if not config_path.is_file():
        return {}
    try:
        import yaml
        with open(config_path, encoding="utf-8") as fh:
            return yaml.safe_load(fh) or {}
    except Exception as exc:
        print(f"[launcher] WARNING: could not read {config_path}: {exc}")
        return {}


def _get(data: dict, *keys: str, default=None):
    node = data
    for k in keys:
        if not isinstance(node, dict):
            return default
        node = node.get(k, default)
    return node


def apply_yaml_to_env(data: dict) -> None:
    """Write YAML values to env vars (only if not already set)."""
    mapping = [
        (("database", "url"),          "DATABASE_URL"),
        (("database", "pool_size"),    "DB_POOL_SIZE"),
        (("database", "max_overflow"), "DB_MAX_OVERFLOW"),
        (("database", "echo"),         "DB_ECHO"),
        (("scheduler", "enabled"),     "SCHEDULER_ENABLED"),
        (("scheduler", "max_workers"), "SCHEDULER_MAX_WORKERS"),
        (("scheduler", "timezone"),    "SCHEDULER_TIMEZONE"),
        (("execution", "timeout"),           "EXECUTION_TIMEOUT"),
        (("execution", "max_output_chars"),  "MAX_OUTPUT_CHARS"),
        (("execution", "retry_delay"),       "DEFAULT_RETRY_DELAY"),
        (("execution", "retention_days"),    "EXECUTION_RETENTION_DAYS"),
        (("security", "secret_key"),      "SECRET_KEY"),
        (("security", "encryption_key"),  "ENCRYPTION_KEY"),
        (("security", "cors_origins"),    "CORS_ORIGINS"),
        (("logging", "level"),  "LOG_LEVEL"),
        (("logging", "format"), "LOG_FORMAT"),
        (("logging", "file"),   "LOG_FILE"),
        (("monitoring", "disk_path"),        "MONITORING_DISK_PATH"),
        (("credentials", "max_per_service"), "CREDENTIALS_MAX_PER_SERVICE"),
        (("frontend", "serve"),    "SERVE_FRONTEND"),
        (("frontend", "dist_dir"), "FRONTEND_DIST_DIR"),
        (("runners", "workspace_dir"), "WORKSPACE_DIR"),
        (("runners", "venv_base_dir"), "VENV_BASE_DIR"),
    ]
    for keys, env_name in mapping:
        if os.environ.get(env_name):
            continue
        value = _get(data, *keys)
        if value is None:
            continue
        if isinstance(value, str) and not value.strip():
            continue
        os.environ[env_name] = str(value)


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------
def main() -> None:
    args = parse_args()

    # Locate config file
    config_path = Path(args.config) if args.config else (BASE / "orchestrator.yaml")
    data = load_yaml(config_path)

    # Apply YAML → env (before importing app.config)
    apply_yaml_to_env(data)

    # CLI flags override everything
    host = args.host or _get(data, "server", "host") or "127.0.0.1"
    port = args.port or int(_get(data, "server", "port") or 8000)
    workers = args.workers or int(_get(data, "server", "workers") or 1)
    log_level = args.log_level or _get(data, "logging", "level") or "info"

    # In bundled mode, always serve the bundled frontend
    if getattr(sys, "frozen", False):
        os.environ.setdefault("SERVE_FRONTEND", "true")
        # Point at the bundled dist folder
        bundled_dist = BUNDLE / "frontend_dist"
        if bundled_dist.is_dir():
            os.environ.setdefault("FRONTEND_DIST_DIR", str(bundled_dist))

    # Set working directory so SQLite relative path resolves correctly
    work_dir = BASE
    os.chdir(work_dir)
    if getattr(sys, "frozen", False):
        # Also fix alembic config path
        os.environ.setdefault("ALEMBIC_CONFIG", str(BUNDLE / "alembic.ini"))

    print(f"[launcher] Starting Orchestrator v{_app_version()}")
    print(f"[launcher] Config:   {config_path}")
    print(f"[launcher] Database: {os.environ.get('DATABASE_URL', 'sqlite:///./orchestrator.db')}")
    print(f"[launcher] Listen:   http://{host}:{port}")
    print()

    # Start uvicorn
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host=host,
        port=port,
        workers=workers,
        log_level=log_level.lower(),
        # Reload is incompatible with frozen executables
        reload=False,
    )


def _app_version() -> str:
    try:
        from app import __version__
        return __version__
    except Exception:
        return "?"


if __name__ == "__main__":
    main()
