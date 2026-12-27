$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
Write-Host 'Wholesale Family 3.3 - EXISTING shop function deployment only'
Write-Host 'Back up first. Apply UPDATE_EXISTING_3_1.sql if backend008/009 were NOT applied; use UPDATE_EXISTING_3_2.sql only if001-009 already exist in the SAME project SQL Editor first.'
Write-Host 'This script does not run SQL, initialize a shop, change Auth members or replace working secrets.'
$confirmed = Read-Host 'Type SAME SHOP after checking your backups, project and completed SQL update'
if ($confirmed -cne 'SAME SHOP') { throw 'Cancelled without deployment' }
$project = Read-Host 'Existing Supabase project reference (not URL)'
if ($project -notmatch '^[a-z0-9]{10,40}$') { throw 'Invalid project reference' }
& npx.cmd --yes supabase login
if ($LASTEXITCODE -ne 0) { throw 'Supabase login failed' }
& npx.cmd --yes supabase link --project-ref $project
if ($LASTEXITCODE -ne 0) { throw 'Supabase link failed' }
foreach ($fn in @('claude-agent','document-extract','system-health','drive-backup','device-link','integration-admin','activity-messages')) {
 & npx.cmd --yes supabase functions deploy $fn --project-ref $project --no-verify-jwt
 if ($LASTEXITCODE -ne 0) { throw ('Function deploy failed: ' + $fn) }
}
Write-Host 'Functions deployed. Each function verifies the bearer token and shop role internally.'
Write-Host 'Set INTEGRATION_MASTER_KEY and optional AI_ALLOWED_HOSTS in Dashboard > Edge Functions > Secrets per REPAIR_AND_INSTALL_3_3.md.'
Write-Host 'Do not replace an existing master key. Existing encrypted providers need the original key.'
Write-Host 'Verify Admin health and device permissions before using new features. Deployment is not a live provider/send test.'
