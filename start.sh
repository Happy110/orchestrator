#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "============================================"
echo "  Orchestrator - Job Scheduling Platform"
echo "============================================"
echo

# ----------------------------------------------------------------
# Read server config from orchestrator.yaml (requires python3 or yq)
# Falls back to safe defaults if neither is available
# ----------------------------------------------------------------
SERVER_HOST="127.0.0.1"
SERVER_PORT=8000
SERVER_RELOAD="false"
SERVER_WORKERS=1

YAML="$SCRIPT_DIR/orchestrator.yaml"
if [ -f "$YAML" ] && command -v python3 &>/dev/null; then
    _yaml_val() {
        python3 -c "
import yaml, sys
try:
    with open('$YAML') as f:
        d = yaml.safe_load(f) or {}
    keys = sys.argv[1].split('.')
    v = d
    for k in keys:
        v = v.get(k, {})
    if v and v != {}:
        print(str(v))
except Exception:
    pass
" "$1" 2>/dev/null
    }
    _h=$(_yaml_val server.host);    [ -n "$_h" ] && SERVER_HOST="$_h"
    _p=$(_yaml_val server.port);    [ -n "$_p" ] && SERVER_PORT="$_p"
    _r=$(_yaml_val server.reload);  [ -n "$_r" ] && SERVER_RELOAD="$_r"
    _w=$(_yaml_val server.workers); [ -n "$_w" ] && SERVER_WORKERS="$_w"
fi

RELOAD_FLAG=""
[ "$SERVER_RELOAD" = "true" ] && RELOAD_FLAG="--reload"

# ----------------------------------------------------------------
# Check prerequisites
# ----------------------------------------------------------------
if ! command -v python3 &>/dev/null; then
    echo "[ERROR] Python 3 not found. Install Python 3.10+ from https://python.org"
    exit 1
fi
echo "[OK] Python found: $(python3 --version)"

if ! command -v node &>/dev/null; then
    echo "[ERROR] Node.js not found. Install Node.js 18+ from https://nodejs.org"
    exit 1
fi
echo "[OK] Node.js found: $(node --version)"

echo
echo "--- Setting up backend ---"

cd "$SCRIPT_DIR/backend"

# Create virtual environment
if [ ! -d ".venv" ]; then
    echo "Creating Python virtual environment..."
    python3 -m venv .venv
    echo "[OK] Virtual environment created"
else
    echo "[OK] Virtual environment already exists"
fi

# Activate and install dependencies
echo "Installing Python dependencies..."
source .venv/bin/activate
pip install -r requirements.txt --quiet
echo "[OK] Python dependencies installed"

# Copy .env if missing
if [ ! -f ".env" ] && [ -f ".env.example" ]; then
    cp .env.example .env
    echo "[OK] Created .env from .env.example"
elif [ -f ".env" ]; then
    echo "[OK] .env already exists"
fi

# Run database migrations
echo "Running database migrations..."
alembic upgrade head
echo "[OK] Database migrations complete"

# Start backend in background
echo "Starting backend server (http://${SERVER_HOST}:${SERVER_PORT})..."
uvicorn app.main:app \
    --host "$SERVER_HOST" \
    --port "$SERVER_PORT" \
    --workers "$SERVER_WORKERS" \
    $RELOAD_FLAG &
BACKEND_PID=$!
echo "[OK] Backend started (PID: $BACKEND_PID)"

echo
echo "--- Setting up frontend ---"

cd "$SCRIPT_DIR/frontend"

if [ ! -d "node_modules" ]; then
    echo "Installing Node.js dependencies (this may take a minute)..."
    npm install
    echo "[OK] Node.js dependencies installed"
else
    echo "[OK] Node.js dependencies already installed"
fi

echo
echo "============================================"
echo "  Orchestrator is starting up"
echo "  Backend:  http://${SERVER_HOST}:${SERVER_PORT}"
echo "  Frontend: http://localhost:5173"
echo "  API Docs: http://${SERVER_HOST}:${SERVER_PORT}/docs"
echo "  Press Ctrl+C to stop all servers."
echo "============================================"
echo

# Trap to kill backend when script exits
trap "echo 'Stopping servers...'; kill $BACKEND_PID 2>/dev/null; exit 0" INT TERM

# Start frontend (foreground)
npm run dev
