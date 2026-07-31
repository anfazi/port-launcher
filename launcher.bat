@echo off
cd /d "%~dp0"

if not exist "node_modules" (
  echo Menginstall Electron pertama kali, mohon tunggu...
  call npm install
)

echo Menjalankan aplikasi...
call npm start
