@echo off
rem Start HongCha Hugme on this computer (needs PostgreSQL running and backend\.env)
if not exist "%~dp0backend\.env" (
  echo backend\.env not found. See README.md
  pause
  exit /b 1
)
start "HongCha API" /D "%~dp0backend" cmd /k npm start
start "HongCha Web" /D "%~dp0frontend" cmd /k npm run dev -- --port 5173 --strictPort --open
