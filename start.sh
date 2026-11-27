#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "============================================"
echo "  Orchestrator - Job Scheduling Platform"
echo "============================================"
echo

# Check Python
if ! command -v python3 &>/dev/null; then
    echo "[ERROR] Python 3 not found. Install Python 3.10+ from https://python.org"
    exit 1
fi
echo "[OK] Python found: $(python3 --version)"

# Check Node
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
echo "Starting backend server (http://localhost:8000)..."
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!
echo "[OK] Backend started (PID: $BACKEND_PID)"

echo
echo "--- Setting up frontend ---"

cd "$SCRIPT_DIR/frontend"

# Install Node dependencies
if [ ! -d "node_modules" ]; then
    echo "Installing Node.js dependencies (this may take a minute)..."
    npm install
    echo "[OK] Node.js dependencies installed"
else
    echo "[OK] Node.js dependencies already installed"
fi

echo
echo "============================================"
echo "  Starting frontend dev server..."
echo "  Backend:  http://localhost:8000"
echo "  Frontend: http://localhost:5173"
echo "  API Docs: http://localhost:8000/docs"
echo "============================================"
echo
echo "Press Ctrl+C to stop all servers."
echo

# Trap to kill backend when script exits
trap "echo 'Stopping servers...'; kill $BACKEND_PID 2>/dev/null; exit 0" INT TERM

# Start frontend (foreground)
npm run dev
