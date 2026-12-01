#!/usr/bin/env bash
set -euo pipefail

echo "================================================="
echo "  Alom's English Center LMS — Linux / cPanel Setup"
echo "================================================="

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js v20+ is required."
  exit 1
fi

NODE_MAJOR=$(node -v | sed 's/v//' | cut -d. -f1)
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Error: Node.js v20+ required (found $(node -v))."
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example — please review DB credentials before production."
fi

echo "Installing dependencies..."
npm install --no-audit --no-fund

echo "Running database migrations and catalog seed..."
npm run setup

echo "Building production frontend and server..."
npm run build

echo ""
echo "Setup complete! Start with: npm start"
echo "Open the app in your browser to finish Super Admin & Security PIN setup."
