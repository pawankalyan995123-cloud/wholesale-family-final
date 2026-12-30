@echo off
setlocal EnableDelayedExpansion
title Wholesale Family - Automatic GitHub Push
echo ============================================================
echo   Wholesale Family 3.5 - Automatic Push to GitHub
echo ============================================================
echo.

REM ---------- Find git (GitHub Desktop ships with git) ----------
set "GIT="
where git >nul 2>&1 && set "GIT=git"
if not defined GIT (
  for /d %%D in ("%LOCALAPPDATA%\GitHubDesktop\app-*") do (
    if exist "%%D\resources\app\git\cmd\git.exe" set "GIT=%%D\resources\app\git\cmd\git.exe"
  )
)
if not defined GIT (
  echo ERROR: Git was not found on this PC.
  echo Please install GitHub Desktop from https://desktop.github.com
  echo then run this file again.
  pause
  exit /b 1
)
echo Using git: %GIT%
echo.

set "REPO_URL=https://github.com/pawankalyan995123-cloud/wholesale-family.git"
set "DEST=%USERPROFILE%\GitHub\wholesale-family"
set "SRC=%~dp0"

REM ---------- If a ZIP is next to this file, extract it automatically ----------
set "ZIPFILE="
for %%F in ("%~dp0*.zip") do set "ZIPFILE=%%F"
if defined ZIPFILE (
  echo Found ZIP file: %ZIPFILE%
  echo Extracting it now...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "if (Test-Path $env:TEMP\wf-push) { Remove-Item -Recurse -Force $env:TEMP\wf-push }; Expand-Archive -Force -LiteralPath '%ZIPFILE%' -DestinationPath $env:TEMP\wf-push"
  if exist "%TEMP%\wf-push\wholesale-family-3.5.0-profile-history" (
    set "SRC=%TEMP%\wf-push\wholesale-family-3.5.0-profile-history\"
  ) else (
    set "SRC=%TEMP%\wf-push\"
  )
  echo.
)

REM ---------- Clone the repo if the folder does not exist yet ----------
if exist "%DEST%\.git" (
  echo Repo folder already exists: %DEST%
) else (
  echo Cloning your GitHub repository...
  "%GIT%" clone "%REPO_URL%" "%DEST%"
  if errorlevel 1 (
    echo.
    echo ERROR: Clone failed. If a sign-in window opened, please complete sign-in
    echo and run this file again. Otherwise screenshot this window and send it to me.
    pause
    exit /b 1
  )
)

REM ---------- Copy the app files into the repo folder ----------
echo Copying Wholesale Family files from:
echo   %SRC%
echo into:
echo   %DEST%
robocopy "%SRC%" "%DEST%" /E /XD .git node_modules installers web-bundle /XF PUSH-TO-GITHUB.bat *.zip /NFL /NDL /NJH /NJS >nul
echo.

REM ---------- Commit and push ----------
cd /d "%DEST%"
"%GIT%" add -A
"%GIT%" commit -m "Wholesale Family 3.5 complete source"
if errorlevel 1 echo Nothing new to commit - files might already be on GitHub.
echo.
echo Pushing to GitHub... if a sign-in window opens, please sign in there.
"%GIT%" push origin HEAD:main
if errorlevel 1 (
  echo.
  echo PUSH FAILED. If a sign-in window appeared, complete it and run this file again.
  echo Otherwise take a screenshot of this whole window and send it to me - I will fix it.
  pause
  exit /b 1
)

echo.
echo ============================================================
echo   SUCCESS! Refresh your GitHub repo page in the browser.
echo   You should now see js, css, index.html and other files.
echo ============================================================
pause
