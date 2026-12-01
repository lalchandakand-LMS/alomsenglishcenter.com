@echo off
echo ===================================================
echo   Alom's English Center LMS - Windows Setup Script
echo ===================================================

where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo Error: Node.js v20+ is required.
  exit /b 1
)

if not exist .env (
  copy .env.example .env >nul
  echo Created .env from .env.example
)

echo Installing npm dependencies...
call npm install --no-audit --no-fund
if %ERRORLEVEL% NEQ 0 exit /b %ERRORLEVEL%

echo Running database migrations and catalog seed...
call npm run setup
if %ERRORLEVEL% NEQ 0 exit /b %ERRORLEVEL%

echo Building production assets...
call npm run build
if %ERRORLEVEL% NEQ 0 exit /b %ERRORLEVEL%

echo.
echo Setup complete! Run "npm start" or "npm run dev" to launch.
