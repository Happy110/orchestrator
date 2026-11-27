@echo off
setlocal enabledelayedexpansion

echo ============================================
echo   Orchestrator - Job Scheduling Platform
echo ============================================
echo.

:: Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found. Install Python 3.10+ from https://python.org
    pause
    exit /b 1
)
echo [OK] Python found

:: Check Node
node --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not found. Install Node.js 18+ from https://nodejs.org
    pause
    exit /b 1
)
echo [OK] Node.js found

echo.
echo --- Setting up backend ---

cd /d "%~dp0backend"

:: Create virtual environment
if not exist ".venv" (
    echo Creating Python virtual environment...
    python -m venv .venv
    if errorlevel 1 (
        echo [ERROR] Failed to create virtual environment
        pause
        exit /b 1
    )
    echo [OK] Virtual environment created
) else (
    echo [OK] Virtual environment already exists
)

:: Activate and install dependencies
echo Installing Python dependencies...
call .venv\Scripts\activate.bat
pip install -r requirements.txt --quiet
if errorlevel 1 (
    echo [ERROR] Failed to install Python dependencies
    pause
    exit /b 1
)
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
if errorlevel 1 (
    echo [ERROR] Database migration failed
    pause
    exit /b 1
)
echo [OK] Database migrations complete

:: Start backend in a new window
echo Starting backend server (http://localhost:8000)...
start "Orchestrator Backend" cmd /k "cd /d %~dp0backend && .venv\Scripts\activate.bat && uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload"

echo.
echo --- Setting up frontend ---

cd /d "%~dp0frontend"

:: Install Node dependencies
if not exist "node_modules" (
    echo Installing Node.js dependencies (this may take a minute)...
    npm install
    if errorlevel 1 (
        echo [ERROR] Failed to install Node.js dependencies
        pause
        exit /b 1
    )
    echo [OK] Node.js dependencies installed
) else (
    echo [OK] Node.js dependencies already installed
)

echo.
echo ============================================
echo   Starting frontend dev server...
echo   Backend:  http://localhost:8000
echo   Frontend: http://localhost:5173
echo   API Docs: http://localhost:8000/docs
echo ============================================
echo.

:: Start frontend (this window stays open showing logs)
npm run dev
