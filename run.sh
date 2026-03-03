#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
PYTHON_VERSION="3.12.12"
VENV_DIR="$ROOT/.venv"
FRONTEND_DIR="$ROOT/frontend"
PORT="${PORT:-8000}"

RED='\033[0;31m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
BOLD='\033[1m'
RESET='\033[0m'

log()  { echo -e "${CYAN}[videocompare]${RESET} $1"; }
ok()   { echo -e "${GREEN}[✓]${RESET} $1"; }
fail() { echo -e "${RED}[✗] $1${RESET}"; exit 1; }

# ── Pre-flight checks ────────────────────────────────────────────────

command -v pyenv  >/dev/null 2>&1 || fail "pyenv not found. Install: brew install pyenv"
command -v node   >/dev/null 2>&1 || fail "node not found. Install: brew install node"
command -v npm    >/dev/null 2>&1 || fail "npm not found. Comes with node."
command -v ffmpeg >/dev/null 2>&1 || fail "ffmpeg not found. Install: brew install ffmpeg"
command -v vmaf   >/dev/null 2>&1 || fail "vmaf not found. Install: brew install libvmaf"

# ── Python via pyenv ──────────────────────────────────────────────────

log "Ensuring Python $PYTHON_VERSION via pyenv..."
pyenv install -s "$PYTHON_VERSION"
ok "Python $PYTHON_VERSION ready"

PYENV_PYTHON="$(pyenv prefix "$PYTHON_VERSION")/bin/python"

# ── Virtual environment ───────────────────────────────────────────────

if [ ! -d "$VENV_DIR" ]; then
    log "Creating virtual environment at .venv..."
    "$PYENV_PYTHON" -m venv "$VENV_DIR"
    ok "Virtual environment created"
else
    ok "Virtual environment exists"
fi

source "$VENV_DIR/bin/activate"

log "Installing Python dependencies..."
pip install --quiet --upgrade pip
pip install --quiet -r "$ROOT/requirements.txt"
ok "Python dependencies installed"

# ── Frontend build ────────────────────────────────────────────────────

log "Building TypeScript frontend..."

if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
    (cd "$FRONTEND_DIR" && npm install --silent)
fi

(cd "$FRONTEND_DIR" && npm run build --silent)
ok "Frontend built → static/js/app.js"

# ── Launch ────────────────────────────────────────────────────────────

echo ""
echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo -e "${BOLD}  VideoCompare running at ${GREEN}http://localhost:${PORT}${RESET}"
echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo ""

cd "$ROOT"
exec python main.py
