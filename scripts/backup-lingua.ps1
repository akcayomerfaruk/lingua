# Takes a copy of the database now. Copies made this way are never deleted automatically.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'database.ps1')
Write-Output "Yedek alindi: $(New-LinguaBackup)"
