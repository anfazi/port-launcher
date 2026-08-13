@echo off
cd /d "%~dp0"

if not exist "node_modules" (
  echo Installing Electron for the first time, please wait...
  call npm install
)

echo Starting Port Launcher...
call npm start
