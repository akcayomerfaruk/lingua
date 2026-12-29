# Shared by the launcher and the backup scripts. Talks to PostgreSQL inside its container.
$DatabaseContainer = 'vocafolio-postgres'
$BackupDir = Join-Path (Split-Path $PSScriptRoot -Parent) 'backups'

function Invoke-Docker {
    & docker @args
    if ($LASTEXITCODE -ne 0) { throw "docker $($args[0]) basarisiz oldu (kod $LASTEXITCODE)." }
}

# Writes backups\<Reason>-<time>.dump and returns its path. Only automatic copies are rotated.
function New-VocafolioBackup([string]$Reason = 'manual', [string]$Container = $DatabaseContainer) {
    $null = New-Item -ItemType Directory -Force -Path $BackupDir
    $name = '{0}-{1}.dump' -f $Reason, (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssfff')
    $inside = "/tmp/$name"
    $partial = Join-Path $BackupDir "$name.partial"
    try {
        Invoke-Docker exec $Container pg_dump -U vocafolio -d vocafolio -Fc -f $inside
        # Reads the whole file, so a damaged copy is noticed now and not on the day it is needed.
        Invoke-Docker exec $Container pg_restore -f /dev/null $inside
        Invoke-Docker cp -q "${Container}:$inside" $partial
    }
    finally { & docker exec $Container rm -f $inside }
    $target = Join-Path $BackupDir $name
    Move-Item -LiteralPath $partial -Destination $target
    if ($Reason -eq 'automatic') {
        Get-ChildItem -LiteralPath $BackupDir -Filter 'automatic-*.dump' | Sort-Object Name -Descending |
            Select-Object -Skip 5 | Remove-Item
    }
    return $target
}

# Copies the local notes that Git ignores (docs and *.md in the project folder) to backups\<Reason>-notes-<time>.zip.
# Returns nothing if there are none. Only automatic copies are rotated.
function New-NotesBackup([string]$Reason = 'manual') {
    $projectDir = Split-Path $PSScriptRoot -Parent
    $files = @(& git -C $projectDir -c core.quotepath=off ls-files --others --ignored --exclude-standard -- docs ':(glob)*.md')
    if ($LASTEXITCODE -ne 0) { throw "git ls-files basarisiz oldu (kod $LASTEXITCODE)." }
    if (!$files) { return }
    Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
    $null = New-Item -ItemType Directory -Force -Path $BackupDir
    $target = Join-Path $BackupDir ('{0}-notes-{1}.zip' -f $Reason, (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssfff'))
    $partial = "$target.partial"
    $zip = [IO.Compression.ZipFile]::Open($partial, 'Create')
    try {
        foreach ($file in $files) {
            $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, (Join-Path $projectDir $file), $file)
        }
    }
    finally { $zip.Dispose() }
    Move-Item -LiteralPath $partial -Destination $target
    if ($Reason -eq 'automatic') {
        Get-ChildItem -LiteralPath $BackupDir -Filter 'automatic-notes-*.zip' | Sort-Object Name -Descending |
            Select-Object -Skip 5 | Remove-Item
    }
    return $target
}

function Test-BackupDue {
    $last = Get-ChildItem -Path $BackupDir -Filter 'automatic-*.dump' -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending | Select-Object -First 1
    return !$last -or $last.LastWriteTime -lt (Get-Date).AddHours(-24)
}

# Fills a second database first; the current one is replaced only after that worked.
# Older backups belong to a database user of another name, so the owner in the file is ignored.
function Restore-VocafolioBackup([string]$File, [string]$Container = $DatabaseContainer) {
    $inside = '/tmp/vocafolio-restore.dump'
    try {
        Invoke-Docker cp -q $File "${Container}:$inside"
        Invoke-Docker exec $Container dropdb -U vocafolio --if-exists vocafolio_restore
        Invoke-Docker exec $Container createdb -U vocafolio vocafolio_restore
        Invoke-Docker exec $Container pg_restore -U vocafolio -d vocafolio_restore --no-owner --single-transaction --exit-on-error $inside
        $swap = 'begin; alter database vocafolio rename to vocafolio_replaced; alter database vocafolio_restore rename to vocafolio; commit;'
        Invoke-Docker exec $Container psql -U vocafolio -d postgres -q -v ON_ERROR_STOP=1 -c $swap
        Invoke-Docker exec $Container dropdb -U vocafolio vocafolio_replaced
    }
    finally { & docker exec $Container rm -f $inside }
}
