#!/usr/bin/env bash
# Orchestrator Platform — Linux/macOS Executable Build
# Creates a self-contained binary via PyInstaller + bundled frontend.
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
OUT="$SCRIPT_DIR/dist"

echo "============================================================"
echo "  Orchestrator — Linux/macOS Executable Build"
echo "============================================================"
echo

# ----------------------------------------------------------------
# 1. Prerequisites
# ----------------------------------------------------------------
command -v python3 &>/dev/null || { echo "[ERROR] python3 not found"; exit 1; }
command -v node    &>/dev/null || { echo "[ERROR] node not found";   exit 1; }
echo "[OK] Python: $(python3 --version)"
echo "[OK] Node.js: $(node --version)"

# ----------------------------------------------------------------
# 2. Build React frontend
# ----------------------------------------------------------------
echo
echo "--- Building frontend ---"
cd "$FRONTEND"
[ ! -d "node_modules" ] && npm install
npm run build
echo "[OK] Frontend built to frontend/dist"

# ----------------------------------------------------------------
# 3. Install Python dependencies + PyInstaller
# ----------------------------------------------------------------
echo
echo "--- Installing Python dependencies ---"
cd "$BACKEND"
[ ! -d ".venv" ] && python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt --quiet
pip install pyinstaller --quiet
echo "[OK] Python dependencies installed"

# ----------------------------------------------------------------
# 4. Run PyInstaller
# ----------------------------------------------------------------
echo
echo "--- Running PyInstaller ---"
cd "$ROOT"
pyinstaller "$SCRIPT_DIR/orchestrator.spec" \
    --distpath "$OUT" \
    --workpath "$SCRIPT_DIR/build_tmp" \
    --noconfirm

# ----------------------------------------------------------------
# 5. Copy config
# ----------------------------------------------------------------
[ -f "$ROOT/orchestrator.yaml" ] && cp "$ROOT/orchestrator.yaml" "$OUT/orchestrator/"
echo "[OK] Copied orchestrator.yaml to dist"

# ----------------------------------------------------------------
# Done
# ----------------------------------------------------------------
echo
echo "============================================================"
echo "  Build complete!"
echo "  Output: $OUT/orchestrator/"
echo "  Run:    $OUT/orchestrator/orchestrator"
echo "============================================================"
echo
echo "Distributable folder: $OUT/orchestrator/"
echo "  - Copy the entire 'orchestrator' directory to the target machine"
echo "  - Edit orchestrator.yaml to configure"
echo "  - Run ./orchestrator to start"
echo "  - Access the app at http://localhost:8000"
echo
