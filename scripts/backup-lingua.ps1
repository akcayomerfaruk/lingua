# Takes a copy of the database and the local notes now. Copies made this way are never deleted automatically.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'database.ps1')
Write-Output "Yedek alindi: $(New-LinguaBackup)"
$notes = New-NotesBackup
if ($notes) { Write-Output "Notlar kopyalandi: $notes" }
