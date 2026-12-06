@echo off
cd /d "%~dp0"
call npm test && call npm run typecheck && call npm run test:e2e
pause
