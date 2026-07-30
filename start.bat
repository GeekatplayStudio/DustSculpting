@echo off
setlocal
title DustForge Local Server
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo DustForge needs Node.js 22.13 or newer.
  echo Download the current LTS version from:
  echo https://nodejs.org/
  echo.
  pause
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo.
  echo npm was not found. Reinstall Node.js from https://nodejs.org/
  echo.
  pause
  exit /b 1
)

node "scripts\start-local.mjs"
set "DUSTFORGE_EXIT=%ERRORLEVEL%"

if not "%DUSTFORGE_EXIT%"=="0" (
  echo.
  echo DustForge stopped because of an error.
  pause
)

exit /b %DUSTFORGE_EXIT%
