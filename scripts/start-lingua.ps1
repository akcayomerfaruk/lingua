param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$projectDir = Split-Path $PSScriptRoot -Parent
function Test-Ready([string]$Url) {
    try { return (Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 }
    catch { return $false }
}
function Test-Port([int]$Port) {
    $client = New-Object Net.Sockets.TcpClient
    try { $task = $client.ConnectAsync('127.0.0.1', $Port); return $task.Wait(500) -and $client.Connected }
    catch { return $false }
    finally { $client.Dispose() }
}
$pythonExe = Join-Path $projectDir 'backend\.venv\Scripts\python.exe'
if (!(Test-Path -LiteralPath $pythonExe)) { throw 'Backend Python bulunamadi.' }
$null = Get-Command node.exe -ErrorAction Stop
if (!(Test-Path -LiteralPath (Join-Path $projectDir 'frontend\node_modules\vite\bin\vite.js'))) { throw 'Frontend bagimliliklari eksik. frontend klasorunde npm install calistirin.' }
. (Join-Path $PSScriptRoot 'terminal-layout.ps1')
if ($CheckOnly) { Write-Output 'On kontrol gecti; yerlesim modulu derlendi, pencere acilmadi.'; exit 0 }
$backendUrl = 'http://127.0.0.1:8010/health'
$frontendUrl = 'http://127.0.0.1:5173/'
foreach ($service in @(
    @{ Label='Backend'; Port=8010; Url=$backendUrl; Runner='run-backend.bat' },
    @{ Label='Frontend'; Port=5173; Url=$frontendUrl; Runner='run-frontend.bat' }
)) {
    if (Test-Ready $service.Url) { Write-Output "$($service.Label) zaten calisiyor."; continue }
    if (Test-Port $service.Port) { throw "Port $($service.Port) dolu ama servis hazir degil. Ikinci sunucu baslatilmadi." }
    # Like NOVA, use the normal Windows console association; do not force conhost.
    Start-Process -FilePath (Join-Path $PSScriptRoot $service.Runner) -WindowStyle Normal | Out-Null
}
$deadline = (Get-Date).AddSeconds(60)
do {
    if ((Test-Ready $backendUrl) -and (Test-Ready $frontendUrl)) {
        if (Set-LinguaTerminalLayout -LeftTitle 'Lingua Backend' -BackendTitle 'Lingua Frontend') {
            Write-Host '[TAMAM] Backend solda, frontend sagda.' -ForegroundColor Green
        } else {
            Write-Warning 'Iki Lingua terminali bulunamadi veya tasinamadi; sunucular calisiyor. Eski baslatmadan kalan pencereleri kapatip yeniden acin.'
        }
        Start-Process $frontendUrl
        Write-Output 'Lingua hazir. Bugun sayfasi acildi.'
        exit 0
    }
    Start-Sleep -Milliseconds 350
} while ((Get-Date) -lt $deadline)
throw 'Sunucular 60 saniye icinde hazir olmadi. Terminaldeki hatayi kontrol edin.'
