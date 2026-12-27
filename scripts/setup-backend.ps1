$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
Write-Host 'Wholesale Family - FIRST-TIME backend setup. Existing shops: use Deploy-3-3-Backend.bat instead.'
Write-Host 'Create project and run all ten SQL migrations; setup-shop.sql is FIRST-TIME provisioning only before continuing.'
$project = Read-Host 'Paste Supabase project reference (not URL)'
if ($project -notmatch '^[a-z0-9]{10,40}$') { throw 'Invalid project reference' }
& npx.cmd --yes supabase login
if ($LASTEXITCODE -ne 0) { throw 'Supabase login failed' }
& npx.cmd --yes supabase link --project-ref $project
if ($LASTEXITCODE -ne 0) { throw 'Supabase link failed' }
$base = Read-Host 'Exact gateway base HTTPS URL, without /v1'
if ($base -notmatch '^https://[a-zA-Z0-9.-]+$') { throw 'Invalid base URL' }
$model = Read-Host 'Exact working gateway model ID'
$format = Read-Host 'Request format: anthropic or openai'
if ($format -notin @('anthropic','openai')) { throw 'Invalid request format' }
$origin = Read-Host 'Website origin (https://your-site.example), or blank if using installed apps only'
if ($origin -and $origin -notmatch '^https://[a-zA-Z0-9.-]+$') { throw 'Invalid website origin' }
$secure = Read-Host 'Paste existing gateway API key (hidden)' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
$temp = Join-Path ([IO.Path]::GetTempPath()) ('wholesale-' + [Guid]::NewGuid().ToString() + '.env')
try {
 $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
 if ($plain -match '[\r\n]' -or $model -match '[\r\n]') { throw 'Invalid newline in input' }
 $lines = @("CLAUDE_KEY=$plain", "CLAUDE_BASE_URL=$base", "CLAUDE_MODEL=$model", "CLAUDE_FORMAT=$format", "APP_ORIGIN=$origin")
 [IO.File]::WriteAllLines($temp,$lines,(New-Object Text.UTF8Encoding($false)))
 & npx.cmd --yes supabase secrets set --env-file $temp
 if ($LASTEXITCODE -ne 0) { throw 'Secret upload failed' }
} finally {
 [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
 $plain = $null
 if (Test-Path $temp) { Remove-Item -Force $temp }
}
foreach ($fn in @('claude-agent','document-extract','system-health','drive-backup','device-link','integration-admin','activity-messages')) {
 & npx.cmd --yes supabase functions deploy $fn --no-verify-jwt
 if ($LASTEXITCODE -ne 0) { throw ('Function deploy failed: ' + $fn) }
}
Write-Host 'Backend function deployment finished. For encrypted providers set INTEGRATION_MASTER_KEY per UPGRADE_AND_SETUP_3_2.md. Drive requires additional OAuth secrets in the guide.'
Write-Host 'Open Admin Advanced setup, sign in, then Check backend health and Test secure AI request.'
