#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is not installed. Install Node.js LTS from https://nodejs.org"
  exit 1
fi

if [ ! -f "frontend/dist/index.html" ]; then
  echo "Building CAP OS frontend for offline mode..."
  (cd frontend && npm install && npm run build)
fi

if [ ! -d "backend/node_modules" ]; then
  echo "Installing backend dependencies..."
  (cd backend && npm install)
fi

echo "Starting CAP OS in Local-First Offline Mode at http://localhost:5001 ..."
echo "Data stored locally at: $ROOT_DIR/backend/data/capos-local-db.json"

(sleep 2 && open "http://localhost:5001" 2>/dev/null || true) &
cd backend
LOCAL_OFFLINE=true exec node server.js --offline
