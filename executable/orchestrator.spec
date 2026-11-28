# -*- mode: python ; coding: utf-8 -*-
# PyInstaller spec for Orchestrator Platform
# Run:  pyinstaller orchestrator.spec  (from the project root)

import sys
from pathlib import Path
from PyInstaller.utils.hooks import collect_all, collect_submodules

ROOT = Path(SPECPATH).parent          # project root
BACKEND = ROOT / "backend"
FRONTEND_DIST = ROOT / "frontend" / "dist"

# ---------------------------------------------------------------------------
# Collect hidden imports and data for all required packages
# ---------------------------------------------------------------------------
datas = []
binaries = []
hiddenimports = []

# FastAPI + starlette
for pkg in ["fastapi", "starlette", "uvicorn", "anyio", "h11", "httptools",
            "websockets", "watchfiles", "yaml", "cryptography",
            "apscheduler", "sqlalchemy", "alembic", "psutil",
            "pydantic", "pydantic_settings", "aiofiles"]:
    try:
        d, b, h = collect_all(pkg)
        datas += d
        binaries += b
        hiddenimports += h
    except Exception:
        pass

# SQLAlchemy dialects
hiddenimports += collect_submodules("sqlalchemy.dialects")
hiddenimports += collect_submodules("sqlalchemy.dialects.sqlite")
hiddenimports += collect_submodules("sqlalchemy.dialects.postgresql")

# Alembic requires its migration scripts as data
alembic_versions = BACKEND / "alembic" / "versions"
datas += [
    (str(BACKEND / "alembic"), "alembic"),
    (str(BACKEND / "alembic.ini"), "."),
]

# Backend application source
datas += [(str(BACKEND / "app"), "app")]

# Frontend build output (served as static files)
if FRONTEND_DIST.is_dir():
    datas += [(str(FRONTEND_DIST), "frontend_dist")]
else:
    print("WARNING: frontend/dist not found — run 'npm run build' first!")

# Default config
datas += [(str(ROOT / "orchestrator.yaml"), ".")]

# ---------------------------------------------------------------------------
# Analysis
# ---------------------------------------------------------------------------
a = Analysis(
    [str(ROOT / "executable" / "launcher.py")],
    pathex=[str(BACKEND)],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports + [
        # Explicit imports that static analysis misses
        "uvicorn.logging",
        "uvicorn.loops",
        "uvicorn.loops.asyncio",
        "uvicorn.protocols",
        "uvicorn.protocols.http",
        "uvicorn.protocols.http.h11_impl",
        "uvicorn.protocols.websockets",
        "uvicorn.lifespan",
        "uvicorn.lifespan.on",
        "email.mime.text",
        "email.mime.multipart",
        "psycopg2",
        "pkg_resources.py2_warn",
        "app.main",
        "app.config",
        "app.database",
        "app.engine.executor",
        "app.engine.scheduler",
        "app.engine.workflow_engine",
        "app.engine.runners.shell_runner",
        "app.engine.runners.command_runner",
        "app.engine.runners.python_runner",
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["tkinter", "matplotlib", "numpy", "pandas", "PIL", "cv2"],
    noarchive=False,
    optimize=1,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="orchestrator",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=True,   # Keep console window so users see logs
    icon=None,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name="orchestrator",
)
