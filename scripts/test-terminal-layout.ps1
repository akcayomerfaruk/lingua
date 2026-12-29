$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'terminal-layout.ps1')
foreach ($case in @(
    @{X=0;Y=0;Width=1920;Height=1040},
    @{X=-1920;Y=30;Width=1920;Height=1050},
    @{X=120;Y=-1080;Width=1365;Height=1000},
    @{X=0;Y=0;Width=2;Height=1}
)) {
    $layout = Get-VocafolioTerminalSplit @case
    if ($layout.Left.X -ne $case.X -or $layout.Left.Y -ne $case.Y) { throw 'Left origin mismatch' }
    if ($layout.Right.Right -ne ($case.X + $case.Width)) { throw 'Right boundary mismatch' }
    if ($layout.Left.Right -gt $layout.Right.Left) { throw 'Windows overlap' }
    if ($layout.Left.Width -lt 1 -or $layout.Right.Width -lt 1) { throw 'Invalid width' }
    if ([Math]::Abs($layout.Left.Width - $layout.Right.Width) -gt 1) { throw 'Unequal halves' }
    if ($layout.Left.Height -ne $case.Height -or $layout.Right.Height -ne $case.Height) { throw 'Height mismatch' }
}
Write-Output 'PASS: 4 screen layouts, native module compilation; no windows opened or moved.'
