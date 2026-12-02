#!/usr/bin/env bash
set -euo pipefail

echo "================================================="
echo "  Alom's English Center LMS — Linux / cPanel Setup"
echo "================================================="

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js 20.19+ or 22.12+ is required by the production toolchain."
  exit 1
fi

NODE_MAJOR=$(node -v | sed 's/v//' | cut -d. -f1)
NODE_MINOR=$(node -p 'process.versions.node.split(".")[1]')
if ! { [ "$NODE_MAJOR" -gt 22 ] || { [ "$NODE_MAJOR" -eq 22 ] && [ "$NODE_MINOR" -ge 12 ]; } || { [ "$NODE_MAJOR" -eq 20 ] && [ "$NODE_MINOR" -ge 19 ]; }; }; then
  echo "Error: Node.js v20+ required (found $(node -v))."
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example."
  echo "IMPORTANT: Edit .env with your cPanel MySQL credentials and unique secrets,"
  echo "then run this installer again. No demo accounts or default admin passwords are created."
  exit 2
fi

if grep -Eiq 'YOUR_CPANEL_|REPLACE_WITH_|MY_APP_URL|replace_with_' .env; then
  echo "Error: .env still contains placeholder values. Configure DB credentials and secrets first."
  exit 1
fi

echo "Installing locked dependencies..."
npm ci --no-audit --no-fund

echo "Building production frontend and server..."
npm run build

echo ""
echo "Build complete. Configure cPanel Setup Node.js App:"
echo "  Startup file: app.js"
echo "  Application mode: Production"
echo "Then restart the app and open the site to complete the one-time Super Admin installer."
echo "Database migrations run automatically when the application starts."
