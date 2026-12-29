param([switch]$CheckOnly, [switch]$Dev)
$ErrorActionPreference = 'Stop'
$projectDir = Split-Path $PSScriptRoot -Parent
function Test-Ready([string]$Url) {
    try { return (Invoke-RestMethod -Uri $Url -TimeoutSec 2).status -eq 'UP' }
    catch { return $false }
}
function Test-Port([int]$Port) {
    $client = New-Object Net.Sockets.TcpClient
    try { $task = $client.ConnectAsync('127.0.0.1', $Port); return $task.Wait(500) -and $client.Connected }
    catch { return $false }
    finally { $client.Dispose() }
}
# Only the development server hands out Vite's own client script.
function Test-DevServer {
    try { return (Invoke-WebRequest -Uri 'http://127.0.0.1:5173/@vite/client' -UseBasicParsing -TimeoutSec 5).Headers['Content-Type'] -match 'javascript' }
    catch { return $false }
}
# Docker writes its complaint to stderr, which must not stop this script.
function Test-Docker {
    $ErrorActionPreference = 'Continue'
    & docker info --format '{{.ServerVersion}}' *> $null
    return $LASTEXITCODE -eq 0
}
$null = Get-Command java.exe -ErrorAction Stop
$null = Get-Command docker.exe -ErrorAction Stop
$null = Get-Command node.exe -ErrorAction Stop
if (!(Test-Path -LiteralPath (Join-Path $projectDir 'frontend\node_modules\vite\bin\vite.js'))) { throw 'Frontend bagimliliklari eksik. frontend klasorunde npm install calistirin.' }
. (Join-Path $PSScriptRoot 'terminal-layout.ps1')
. (Join-Path $PSScriptRoot 'database.ps1')
if ($CheckOnly) { Write-Output 'On kontrol gecti; yerlesim modulu derlendi, pencere acilmadi.'; exit 0 }
if (!(Test-Docker)) {
    Write-Output 'Docker Desktop baslatiliyor...'
    Start-Process -FilePath (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe')
    $deadline = (Get-Date).AddMinutes(3)
    while (!(Test-Docker)) {
        if ((Get-Date) -gt $deadline) { throw 'Docker Desktop 3 dakikada hazir olmadi. Docker penceresini kontrol edip yeniden deneyin.' }
        Start-Sleep -Seconds 2
    }
}
Invoke-Docker compose -f (Join-Path $projectDir 'backend\compose.yaml') up -d --wait
# Before the server starts, so the copy also precedes any change of the tables.
if (Test-BackupDue) {
    try { $null = New-NotesBackup 'automatic' }
    catch { Write-Warning "Notlar kopyalanamadi, Vocafolio yine de aciliyor: $_" }
    try { Write-Output "Gunluk yedek alindi: $(New-VocafolioBackup 'automatic')" }
    catch { Write-Warning "Gunluk yedek alinamadi, Vocafolio yine de aciliyor: $_" }
}
$backendUrl = 'http://127.0.0.1:8020/actuator/health'
# Goes through the frontend to the server, so a frontend started for another server does not count.
$frontendUrl = 'http://127.0.0.1:5173/actuator/health'
$frontendRunner = if ($Dev) { 'run-frontend-dev.bat' } else { 'run-frontend.bat' }
$serverStarted = $false
foreach ($service in @(
    @{ Label='Backend'; Port=8020; Url=$backendUrl; Runner='run-backend.bat' },
    @{ Label='Frontend'; Port=5173; Url=$frontendUrl; Runner=$frontendRunner }
)) {
    if ($service.Label -eq 'Frontend' -and (Test-Port $service.Port) -and (Test-DevServer) -ne [bool]$Dev) {
        throw "Arayuz zaten $(if ($Dev) { 'gunluk' } else { 'gelistirme' }) modunda acik. 'Vocafolio Frontend' penceresini kapatip yeniden deneyin."
    }
    if (Test-Ready $service.Url) { Write-Output "$($service.Label) zaten calisiyor."; continue }
    # A frontend window left open works again as soon as the server is back.
    if ($service.Label -eq 'Frontend' -and $serverStarted -and (Test-Port $service.Port)) { Write-Output 'Frontend sunucuyu bekliyor.'; continue }
    if (Test-Port $service.Port) { throw "Port $($service.Port) dolu ama servis hazir degil. Ikinci sunucu baslatilmadi." }
    # Like NOVA, use the normal Windows console association; do not force conhost.
    Start-Process -FilePath (Join-Path $PSScriptRoot $service.Runner) -WindowStyle Normal | Out-Null
    if ($service.Label -eq 'Backend') { $serverStarted = $true }
}
$deadline = (Get-Date).AddSeconds(180)
do {
    if ((Test-Ready $backendUrl) -and (Test-Ready $frontendUrl)) {
        if (Set-VocafolioTerminalLayout -LeftTitle 'Vocafolio Backend' -BackendTitle 'Vocafolio Frontend') {
            Write-Host '[TAMAM] Backend solda, frontend sagda.' -ForegroundColor Green
        } else {
            Write-Warning 'Iki Vocafolio terminali bulunamadi veya tasinamadi; sunucular calisiyor. Eski baslatmadan kalan pencereleri kapatip yeniden acin.'
        }
        Start-Process 'http://127.0.0.1:5173/'
        Write-Output 'Vocafolio hazir. Bugun sayfasi acildi.'
        exit 0
    }
    Start-Sleep -Milliseconds 350
} while ((Get-Date) -lt $deadline)
throw 'Sunucular 180 saniye icinde hazir olmadi. Terminaldeki hatayi kontrol edin.'
