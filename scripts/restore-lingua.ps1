# Replaces the whole database with a backup. Lingua must be closed; the current state is backed up first.
param([Parameter(Mandatory = $true)][string]$File, [switch]$Force)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'database.ps1')
$source = (Resolve-Path -LiteralPath $File).Path
if (Get-NetTCPConnection -LocalPort 8020 -State Listen -ErrorAction SilentlyContinue) {
    throw 'Once Lingua Backend penceresini kapatin.'
}
if (!$Force -and (Read-Host "Simdiki veriler $(Split-Path $source -Leaf) ile degistirilecek. Devam icin EVET yazin") -cne 'EVET') {
    Write-Output 'Vazgecildi.'
    exit 0
}
Write-Output "Simdiki durumun yedegi: $(New-LinguaBackup 'before-restore')"
Restore-LinguaBackup $source
Write-Output 'Yedek geri yuklendi. Lingua yu acabilirsiniz.'
