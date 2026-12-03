#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Food Safety Control - one-command local launcher (no Docker required).
#
# Creates .venv on first run, installs dependencies if needed, builds the SPA,
# uses a local SQLite database with demo data, and starts the app on port 8015.
#
# Usage:
#   ./start.sh                 # start on http://127.0.0.1:8015
#   ./start.sh --reset         # delete the local SQLite demo database first
#   ./start.sh --reload        # auto-reload the API while editing
#   ./start.sh --build         # force a fresh frontend build
#   ./start.sh --no-build      # start even if frontend/dist is missing
#   ./start.sh --port 9000     # use a different port
# ---------------------------------------------------------------------------
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

PORT="${APP_PORT:-8015}"
HOST="${APP_HOST:-127.0.0.1}"
VENV_DIR="${VENV_DIR:-$ROOT_DIR/.venv}"
PYTHON_BIN="${PYTHON_BIN:-python3}"
DB_PATH="${FSC_SQLITE_PATH:-$ROOT_DIR/foodsafety.db}"
BUILD=1
RELOAD=0
RESET=0

usage() {
  cat <<'EOF'
Food Safety Control - local launcher

  ./start.sh                 Start with SQLite + demo data on port 8015
  ./start.sh --reset         Reset the local SQLite demo database
  ./start.sh --reload        Enable API auto-reload for development
  ./start.sh --build         Force a fresh frontend build
  ./start.sh --no-build      Start without building the frontend
  ./start.sh --port <port>   Use a custom port (default 8015)
  ./start.sh --host <host>   Bind a custom host (default 127.0.0.1)
  ./start.sh --help          Show this help

Environment overrides: APP_PORT, APP_HOST, DATABASE_URL, SECRET_KEY,
DEMO_PASSWORD, SEED_DEMO_DATA, AUTO_CREATE_TABLES, VENV_DIR, FSC_SQLITE_PATH.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --port)
      PORT="${2:?--port needs a value}"
      shift 2
      ;;
    --host)
      HOST="${2:?--host needs a value}"
      shift 2
      ;;
    --build)
      BUILD=1
      shift
      ;;
    --no-build)
      BUILD=0
      shift
      ;;
    --reload)
      RELOAD=1
      shift
      ;;
    --reset)
      RESET=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  echo "Python 3 is required. Install python3 and python3-venv, then try again." >&2
  exit 1
fi

if [[ ! -x "$VENV_DIR/bin/python" ]]; then
  echo "Creating Python virtual environment in .venv ..."
  "$PYTHON_BIN" -m venv "$VENV_DIR"
fi

PY="$VENV_DIR/bin/python"
if ! "$PY" -c "import fastapi, sqlalchemy, uvicorn" >/dev/null 2>&1; then
  echo "Installing backend dependencies (first run only) ..."
  "$PY" -m pip install --upgrade pip
  "$PY" -m pip install -r requirements.txt
fi

if [[ "$RESET" -eq 1 ]]; then
  if [[ -n "${DATABASE_URL:-}" && "$DATABASE_URL" != sqlite* ]]; then
    echo "--reset only removes the local SQLite demo database, but DATABASE_URL points elsewhere." >&2
    echo "Remove the external database manually if that is really what you want." >&2
    exit 1
  fi
  echo "Resetting local demo database: $DB_PATH"
  rm -f "$DB_PATH" "$DB_PATH-wal" "$DB_PATH-shm"
fi

if [[ "$BUILD" -eq 1 && ! -f "$ROOT_DIR/frontend/dist/index.html" ]]; then
  if command -v npm >/dev/null 2>&1; then
    if [[ ! -d "$ROOT_DIR/frontend/node_modules" ]]; then
      echo "Installing frontend dependencies (first run only) ..."
      (cd frontend && npm ci --no-audit --no-fund)
    fi
    echo "Building the web app ..."
    (cd frontend && npm run build)
  else
    echo "Warning: npm was not found and frontend/dist is missing." >&2
    echo "The API will start, but the web UI will not be available." >&2
    echo "Install Node.js 20+ and rerun ./start.sh, or use Docker Compose." >&2
  fi
fi

# Use local SQLite by default. An explicitly exported DATABASE_URL wins.
if [[ -z "${DATABASE_URL:-}" ]]; then
  export DATABASE_URL="sqlite:///$DB_PATH"
fi
if [[ "$DATABASE_URL" == sqlite* ]]; then
  export AUTO_CREATE_TABLES="${AUTO_CREATE_TABLES:-true}"
else
  export AUTO_CREATE_TABLES="${AUTO_CREATE_TABLES:-false}"
fi
export SEED_DEMO_DATA="${SEED_DEMO_DATA:-true}"
export ENVIRONMENT="${ENVIRONMENT:-development}"
export APP_PORT="$PORT"

echo
echo "Food Safety Control is starting:"
echo "  Web UI    http://$HOST:$PORT"
echo "  API docs  http://$HOST:$PORT/docs"
echo "  Health    http://$HOST:$PORT/api/health"
echo
if [[ "$SEED_DEMO_DATA" == "true" ]]; then
  echo "Demo sign-in (seeded on first run):"
  echo "  owner@majimaji.co.tz / ${DEMO_PASSWORD:-FoodSafe2026!}"
  echo "  superadmin@foodsafe.co.tz / ${DEMO_PASSWORD:-FoodSafe2026!}"
  echo "Disable demo data with SEED_DEMO_DATA=false before a real pilot."
  echo
fi

if [[ "$RELOAD" -eq 1 ]]; then
  exec "$PY" -m uvicorn app.main:app --host "$HOST" --port "$PORT" --reload
fi
exec "$PY" -m uvicorn app.main:app --host "$HOST" --port "$PORT"
