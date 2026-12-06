@echo off
cd /d "%~dp0"
if /I "%~1"=="demo" (
  call npm run dev:demo
) else (
  call npm run dev
)
if errorlevel 1 pause
