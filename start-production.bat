@echo off
setlocal enabledelayedexpansion

echo ============================================
echo   Orchestrator — Production Mode
echo   (single process, serves built frontend)
echo ============================================
echo.

set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "FRONTEND=%ROOT%frontend"

:: Read server settings from orchestrator.yaml
set "SERVER_HOST=127.0.0.1"
set "SERVER_PORT=8000"
set "SERVER_WORKERS=1"

set "YAML=%ROOT%orchestrator.yaml"
if exist "%YAML%" (
    for /f "tokens=1,* delims=: " %%A in ('findstr /r "host\|port\|workers" "%YAML%"') do (
        set "KEY=%%A"
        set "VAL=%%B"
        set "VAL=!VAL:"=!"
        if "!KEY!"=="host"    set "SERVER_HOST=!VAL!"
        if "!KEY!"=="port"    set "SERVER_PORT=!VAL!"
        if "!KEY!"=="workers" set "SERVER_WORKERS=!VAL!"
    )
)

:: ---- Build frontend --------------------------------------------------------
echo --- Building React frontend ---
cd /d "%FRONTEND%"
if not exist "node_modules" (
    echo Installing npm dependencies...
    npm install
)
npm run build
if errorlevel 1 ( echo [ERROR] Frontend build failed & pause & exit /b 1 )
echo [OK] Frontend built

:: ---- Backend setup ---------------------------------------------------------
cd /d "%BACKEND%"
if not exist ".venv" (
    python -m venv .venv
)
call .venv\Scripts\activate.bat
pip install -r requirements.txt --quiet
alembic upgrade head
if errorlevel 1 ( echo [ERROR] Migration failed & pause & exit /b 1 )

:: ---- Start -----------------------------------------------------------------
echo.
echo ============================================
echo   Starting production server
echo   URL: http://!SERVER_HOST!:!SERVER_PORT!
echo   Workers: !SERVER_WORKERS!
echo ============================================
echo.

uvicorn app.main:app ^
    --host !SERVER_HOST! ^
    --port !SERVER_PORT! ^
    --workers !SERVER_WORKERS!
