@echo off
setlocal
cd /d "%~dp0"
if not exist "%~dp0scripts\windows-desktop.ps1" goto missing
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NoExit -ExecutionPolicy Bypass -File "%~dp0scripts\windows-desktop.ps1" -Mode Launch
pause
exit /b
:missing
echo Required files are missing. Right-click the ZIP and choose Extract All first.
echo Keep this BAT in the extracted project folder, beside package.json and scripts.
pause
