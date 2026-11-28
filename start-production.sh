#!/usr/bin/env bash
# Orchestrator — Production Mode
# Builds the frontend, then runs a single uvicorn process that serves both
# the API and the built React app as static files.
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$SCRIPT_DIR/backend"
FRONTEND="$SCRIPT_DIR/frontend"
YAML="$SCRIPT_DIR/orchestrator.yaml"

echo "============================================"
echo "  Orchestrator — Production Mode"
echo "============================================"
echo

# Read config from YAML
SERVER_HOST="127.0.0.1"
SERVER_PORT=8000
SERVER_WORKERS=1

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
    _w=$(_yaml_val server.workers); [ -n "$_w" ] && SERVER_WORKERS="$_w"
fi

# Build frontend
echo "--- Building React frontend ---"
cd "$FRONTEND"
[ ! -d "node_modules" ] && npm install
npm run build
echo "[OK] Frontend built"

# Backend setup
echo "--- Setting up backend ---"
cd "$BACKEND"
[ ! -d ".venv" ] && python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt --quiet
alembic upgrade head
echo "[OK] Migrations complete"

echo
echo "============================================"
echo "  Starting production server"
echo "  URL:     http://${SERVER_HOST}:${SERVER_PORT}"
echo "  Workers: ${SERVER_WORKERS}"
echo "  Press Ctrl+C to stop."
echo "============================================"
echo

uvicorn app.main:app \
    --host "$SERVER_HOST" \
    --port "$SERVER_PORT" \
    --workers "$SERVER_WORKERS"
