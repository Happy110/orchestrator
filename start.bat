@echo off
setlocal enabledelayedexpansion

echo ============================================
echo   Orchestrator - Job Scheduling Platform
echo ============================================
echo.

:: ----------------------------------------------------------------
:: Read server config from orchestrator.yaml (if present)
:: Defaults match the YAML defaults
:: ----------------------------------------------------------------
set "SERVER_HOST=127.0.0.1"
set "SERVER_PORT=8000"
set "SERVER_RELOAD=false"
set "SERVER_WORKERS=1"

set "YAML=%~dp0orchestrator.yaml"
if exist "%YAML%" (
    for /f "tokens=1,* delims=: " %%A in ('findstr /r "host\|port\|reload\|workers" "%YAML%"') do (
        set "KEY=%%A"
        set "VAL=%%B"
        if "!KEY!"=="host"    set "SERVER_HOST=!VAL!"
        if "!KEY!"=="port"    set "SERVER_PORT=!VAL!"
        if "!KEY!"=="reload"  set "SERVER_RELOAD=!VAL!"
        if "!KEY!"=="workers" set "SERVER_WORKERS=!VAL!"
    )
)

:: Strip quotes and spaces from values
for %%V in (SERVER_HOST SERVER_PORT SERVER_RELOAD SERVER_WORKERS) do (
    set "TMP=!%%V!"
    set "TMP=!TMP:"=!"
    set "%%V=!TMP!"
)

set "RELOAD_FLAG="
if /i "!SERVER_RELOAD!"=="true" set "RELOAD_FLAG=--reload"

:: ----------------------------------------------------------------
:: Check prerequisites
:: ----------------------------------------------------------------
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found. Install Python 3.10+ from https://python.org
    pause & exit /b 1
)
echo [OK] Python found

node --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not found. Install Node.js 18+ from https://nodejs.org
    pause & exit /b 1
)
echo [OK] Node.js found

echo.
echo --- Setting up backend ---

cd /d "%~dp0backend"

:: Create virtual environment
if not exist ".venv" (
    echo Creating Python virtual environment...
    python -m venv .venv
    if errorlevel 1 ( echo [ERROR] Failed to create venv & pause & exit /b 1 )
    echo [OK] Virtual environment created
) else (
    echo [OK] Virtual environment already exists
)

:: Install / upgrade dependencies
echo Installing Python dependencies...
call .venv\Scripts\activate.bat
pip install -r requirements.txt --quiet
if errorlevel 1 ( echo [ERROR] pip install failed & pause & exit /b 1 )
echo [OK] Python dependencies installed

:: Copy .env if missing
if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >nul
        echo [OK] Created .env from .env.example
    )
) else (
    echo [OK] .env already exists
)

:: Run database migrations
echo Running database migrations...
alembic upgrade head
if errorlevel 1 ( echo [ERROR] Migration failed & pause & exit /b 1 )
echo [OK] Migrations complete

:: Start backend in a new window
echo Starting backend server (http://!SERVER_HOST!:!SERVER_PORT!)...
start "Orchestrator Backend" cmd /k "cd /d %~dp0backend && .venv\Scripts\activate.bat && uvicorn app.main:app --host !SERVER_HOST! --port !SERVER_PORT! --workers !SERVER_WORKERS! !RELOAD_FLAG!"

echo.
echo --- Setting up frontend ---

cd /d "%~dp0frontend"

if not exist "node_modules" (
    echo Installing Node.js dependencies...
    npm install
    if errorlevel 1 ( echo [ERROR] npm install failed & pause & exit /b 1 )
    echo [OK] Node.js dependencies installed
) else (
    echo [OK] Node.js dependencies already installed
)

echo.
echo ============================================
echo   Orchestrator is starting up
echo   Backend:  http://!SERVER_HOST!:!SERVER_PORT!
echo   Frontend: http://localhost:5173
echo   API Docs: http://!SERVER_HOST!:!SERVER_PORT!/docs
echo ============================================
echo.

:: Start frontend dev server (stays in this window)
npm run dev
