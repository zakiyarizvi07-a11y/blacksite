@echo off
setlocal
cd /d "%~dp0"
title BLACKSITE - Cybersecurity Investigation Simulator

echo ==================================================
echo   BLACKSITE - Cybersecurity Investigation Simulator
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  echo Install Node.js 22+ from https://nodejs.org/ and try again.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/3] Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo [2/3] Building BLACKSITE...
  call npm run build
  if errorlevel 1 (
    echo [ERROR] Build failed.
    pause
    exit /b 1
  )
) else (
  if not exist "dist\server\server\index.js" (
    echo [2/3] Building BLACKSITE server...
    call npm run build
    if errorlevel 1 (
      echo [ERROR] Build failed.
      pause
      exit /b 1
    )
  )
)

echo [3/3] Starting BLACKSITE server on http://localhost:3001 ...
echo       Opening browser automatically. Close this window to stop the server.
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3001"
node dist/server/server/index.js

echo.
echo Server stopped.
pause
