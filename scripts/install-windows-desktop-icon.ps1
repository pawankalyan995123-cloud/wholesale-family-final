$ErrorActionPreference = 'Stop'
try {
    $root = Split-Path -Parent $PSScriptRoot
    $launcher = Join-Path $root 'Open-Wholesale-Family.bat'
    if (!(Test-Path -LiteralPath $launcher) -or !(Test-Path -LiteralPath (Join-Path $root 'package.json'))) {
        throw 'Extract the entire project ZIP first. Required files are missing.'
    }
    $desktop = [Environment]::GetFolderPath('Desktop')
    if ([string]::IsNullOrWhiteSpace($desktop)) { throw 'Your Windows desktop folder could not be found.' }
    $link = Join-Path $desktop 'Wholesale Family.lnk'
    if (Test-Path -LiteralPath $link) {
        $backup = Join-Path $desktop ('Wholesale Family - previous shortcut ' + [Guid]::NewGuid().ToString('N').Substring(0,8) + '.lnk')
        Copy-Item -LiteralPath $link -Destination $backup
        Write-Host ('Previous shortcut preserved: ' + $backup)
    }
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($link)
    $shortcut.TargetPath = $env:ComSpec
    $shortcut.Arguments = '/d /s /c ""' + $launcher + '""'
    $shortcut.WorkingDirectory = $root
    $shortcut.Description = 'Open Wholesale Family from this source folder (Node.js required)'
    $icon = Join-Path $root 'assets\icon.ico'
    if (Test-Path -LiteralPath $icon) { $shortcut.IconLocation = $icon + ',0' }
    $shortcut.Save()
    Write-Host ('Desktop shortcut created: ' + $link)
    Write-Host 'Requires Node.js 22.12+ and internet for the first dependency installation.'
    Write-Host 'Keep the extracted folder. Moving/deleting it breaks this shortcut.'
    return
} catch {
    Write-Host ('Could not create shortcut: ' + $_.Exception.Message) -ForegroundColor Red
    throw $_.Exception
}
