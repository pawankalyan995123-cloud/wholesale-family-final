param([ValidateSet('Setup','Launch','Check')][string]$Mode = 'Setup')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$transcribing = $false
$log = $null
function Run-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw ('Command failed with exit code ' + $LASTEXITCODE + ': ' + $Program + ' ' + ($Arguments -join ' ')) }
}
try {
    Set-Location -LiteralPath $root
    $logDir = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'WholesaleFamily-Launcher-Logs'
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
    $log = Join-Path $logDir ('Desktop-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + $Mode + '.txt')
    Start-Transcript -LiteralPath $log -Force | Out-Null
    $transcribing = $true
    Write-Host 'WHOLESALE FAMILY - WINDOWS DESKTOP SETUP' -ForegroundColor Cyan
    Write-Host ('Mode: ' + $Mode)
    Write-Host ('Folder: ' + $root)
    Write-Host ('Log: ' + $log)
    foreach ($required in @('package.json','package-lock.json','desktop\main.cjs','scripts\build-web.mjs','Open-Wholesale-Family.bat')) {
        if (!(Test-Path -LiteralPath (Join-Path $root $required))) { throw ('Missing ' + $required + '. Right-click the ZIP, Extract All, and run from the extracted folder.') }
    }
    if (![Environment]::Is64BitOperatingSystem) { throw 'This project requires a supported 64-bit Windows computer.' }
    $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
    $npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (!$nodeCommand -or !$npmCommand) { throw 'Node.js/npm not found. Install Node.js LTS (version 22.12 or newer) from https://nodejs.org/ with Add to PATH enabled. Close this window and run setup again.' }
    $node = $nodeCommand.Source
    $npm = $npmCommand.Source
    Run-Checked -Program $node -Arguments @((Join-Path $PSScriptRoot 'check-windows-node.cjs'))
    Run-Checked -Program $npm -Arguments @('--version')
    if ($Mode -eq 'Check') {
        Write-Host 'Prerequisite checks passed. Run Install-Windows-Desktop-App-Icon.bat next.' -ForegroundColor Green
    } else {
        $stamp = Join-Path $root 'node_modules\.wholesale-windows-lock-sha256'
        $hash = (Get-FileHash -LiteralPath (Join-Path $root 'package-lock.json') -Algorithm SHA256).Hash
        $electron = Join-Path $root 'node_modules\electron\dist\electron.exe'
        $ready = (Test-Path -LiteralPath $electron) -and (Test-Path -LiteralPath (Join-Path $root 'node_modules\esbuild\package.json')) -and (Test-Path -LiteralPath $stamp)
        if ($ready) { $ready = ((Get-Content -LiteralPath $stamp -Raw).Trim() -eq $hash) }
        if (!$ready) {
            Write-Host 'Installing locked project dependencies. Internet is required. This can take several minutes.' -ForegroundColor Yellow
            Write-Host 'Do not close this window. npm installs packages first; the Electron runtime is installed explicitly afterwards.'
            Run-Checked -Program $npm -Arguments @('ci','--no-fund','--no-audit')
            # Electron 45 has no npm postinstall; its CLI downloads on demand.
            # Direct executable launch therefore needs an explicit installer step.
            $electronInstaller = Join-Path $root 'node_modules\electron\install.js'
            if (!(Test-Path -LiteralPath $electronInstaller)) { throw 'Electron installer is missing after npm ci. Send this setup log.' }
            Write-Host 'Downloading/verifying Electron desktop runtime. Wait for this step to finish.' -ForegroundColor Yellow
            Run-Checked -Program $node -Arguments @($electronInstaller)
            if (!(Test-Path -LiteralPath $electron)) { throw 'Electron runtime installer finished but electron.exe is missing. Send this log and check for any Windows Security notification. Do not disable protections or clear shop data.' }
            Set-Content -LiteralPath $stamp -Value $hash -Encoding ASCII
        }
        Write-Host 'Building application assets...'
        Run-Checked -Program $node -Arguments @((Join-Path $root 'scripts\build-web.mjs'))
        if ($Mode -eq 'Setup') {
            & (Join-Path $PSScriptRoot 'install-windows-desktop-icon.ps1')
            Write-Host 'SETUP COMPLETE. Open Wholesale Family from your desktop, or run Open-Wholesale-Family.bat.' -ForegroundColor Green
        } else {
            # Avoid inheriting a developer setting that starts Electron as plain Node.
            Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
            Write-Host 'Opening Wholesale Family. Leave this window open until the app closes.' -ForegroundColor Green
            $process = Start-Process -FilePath $electron -ArgumentList '.' -WorkingDirectory $root -Wait -PassThru
            if ($process.ExitCode -ne 0) { throw ('Electron exited with code ' + $process.ExitCode + '. Send this log and a screenshot of any app error.') }
            Write-Host 'App process finished. If an existing instance was open, check the taskbar.'
        }
    }
} catch {
    Write-Host ''
    Write-Host ('NOT COMPLETE: ' + $_.Exception.Message) -ForegroundColor Red
    Write-Host 'Send a screenshot and the log file to support. Do not uninstall, reset your shop or clear app data.' -ForegroundColor Yellow
} finally {
    if ($transcribing) { Stop-Transcript | Out-Null }
    if ($log) { Write-Host ('Log location: ' + $log) }
    Write-Host 'This window stays open so you can read the result. Close it when finished.'
}
