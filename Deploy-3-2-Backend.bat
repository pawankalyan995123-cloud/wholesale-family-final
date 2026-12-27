@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\deploy-3-2-backend.ps1"
if errorlevel 1 (
 echo Deployment stopped. Read the error above. Do not reinitialize your shop.
 pause
 exit /b 1
)
pause
