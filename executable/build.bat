@echo off
setlocal enabledelayedexpansion
echo ============================================================
echo   Orchestrator — Windows Executable Build
echo ============================================================
echo.

set "ROOT=%~dp0.."
set "BACKEND=%ROOT%\backend"
set "FRONTEND=%ROOT%\frontend"
set "OUT=%~dp0dist"

:: ----------------------------------------------------------------
:: 1. Prerequisites check
:: ----------------------------------------------------------------
python --version >nul 2>&1
if errorlevel 1 ( echo [ERROR] Python not found & pause & exit /b 1 )
echo [OK] Python: found

node --version >nul 2>&1
if errorlevel 1 ( echo [ERROR] Node.js not found & pause & exit /b 1 )
echo [OK] Node.js: found

:: ----------------------------------------------------------------
:: 2. Build React frontend
:: ----------------------------------------------------------------
echo.
echo --- Building frontend ---
cd /d "%FRONTEND%"
if not exist "node_modules" (
    echo Installing npm dependencies...
    npm install
    if errorlevel 1 ( echo [ERROR] npm install failed & pause & exit /b 1 )
)
echo Building React app...
npm run build
if errorlevel 1 ( echo [ERROR] Frontend build failed & pause & exit /b 1 )
echo [OK] Frontend built to frontend\dist

:: ----------------------------------------------------------------
:: 3. Install Python dependencies (including PyInstaller)
:: ----------------------------------------------------------------
echo.
echo --- Installing Python dependencies ---
cd /d "%BACKEND%"
if not exist ".venv" (
    python -m venv .venv
)
call .venv\Scripts\activate.bat
pip install -r requirements.txt --quiet
pip install pyinstaller --quiet
if errorlevel 1 ( echo [ERROR] pip install failed & pause & exit /b 1 )
echo [OK] Python dependencies installed

:: ----------------------------------------------------------------
:: 4. Run PyInstaller
:: ----------------------------------------------------------------
echo.
echo --- Running PyInstaller ---
cd /d "%ROOT%"
pyinstaller "%~dp0orchestrator.spec" --distpath "%OUT%" --workpath "%~dp0build_tmp" --noconfirm
if errorlevel 1 ( echo [ERROR] PyInstaller failed & pause & exit /b 1 )

:: ----------------------------------------------------------------
:: 5. Copy config file to dist
:: ----------------------------------------------------------------
if exist "%ROOT%\orchestrator.yaml" (
    copy "%ROOT%\orchestrator.yaml" "%OUT%\orchestrator\" >nul
    echo [OK] Copied orchestrator.yaml to dist
)

:: ----------------------------------------------------------------
:: Done
:: ----------------------------------------------------------------
echo.
echo ============================================================
echo   Build complete!
echo   Output: %OUT%\orchestrator\
echo   Run:    %OUT%\orchestrator\orchestrator.exe
echo ============================================================
echo.
echo Distributable folder: %OUT%\orchestrator\
echo   - Copy the entire 'orchestrator' folder to the target machine
echo   - Edit orchestrator.yaml to configure
echo   - Double-click orchestrator.exe to start
echo.
pause
