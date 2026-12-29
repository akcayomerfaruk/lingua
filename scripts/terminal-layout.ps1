Set-StrictMode -Version Latest

Add-Type -AssemblyName System.Windows.Forms

if (-not ("VocafolioTerminalNative" -as [type])) {
    Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class VocafolioTerminalNative
{
    public delegate bool EnumWindowsProc(IntPtr window, IntPtr parameter);

    [DllImport("kernel32.dll")]
    public static extern IntPtr GetConsoleWindow();

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool IsWindowVisible(IntPtr window);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool ShowWindow(IntPtr window, int command);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool MoveWindow(
        IntPtr window,
        int x,
        int y,
        int width,
        int height,
        [MarshalAs(UnmanagedType.Bool)] bool repaint
    );

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool EnumWindows(EnumWindowsProc callback, IntPtr parameter);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr window, StringBuilder text, int maxCount);

    public static IntPtr FindVisibleWindow(string titleFragment)
    {
        IntPtr match = IntPtr.Zero;
        EnumWindows(delegate (IntPtr window, IntPtr parameter) {
            if (!IsWindowVisible(window)) return true;
            StringBuilder title = new StringBuilder(512);
            GetWindowText(window, title, title.Capacity);
            if (title.ToString().IndexOf(titleFragment, StringComparison.OrdinalIgnoreCase) >= 0) {
                match = window;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return match;
    }
}
"@
}

function Get-VocafolioTerminalSplit {
    param(
        [Parameter(Mandatory = $true)][int]$X,
        [Parameter(Mandatory = $true)][int]$Y,
        [Parameter(Mandatory = $true)][ValidateRange(2, 100000)][int]$Width,
        [Parameter(Mandatory = $true)][ValidateRange(1, 100000)][int]$Height,
        [ValidateRange(0, 1000)][int]$Gap = 8
    )

    $effectiveGap = [Math]::Min($Gap, $Width - 2)
    $leftWidth = [Math]::Floor(($Width - $effectiveGap) / 2)
    $rightWidth = $Width - $effectiveGap - $leftWidth

    [pscustomobject]@{
        Left = [System.Drawing.Rectangle]::new($X, $Y, $leftWidth, $Height)
        Right = [System.Drawing.Rectangle]::new($X + $leftWidth + $effectiveGap, $Y, $rightWidth, $Height)
    }
}

function Set-VocafolioTerminalLayout {
    param(
        [Parameter(Mandatory = $true)][string]$LeftTitle,
        [Parameter(Mandatory = $true)][string]$BackendTitle,
        [int]$WaitMilliseconds = 5000
    )

    $LauncherHandle = [IntPtr]::Zero
    $backendHandle = [IntPtr]::Zero
    $deadline = [DateTime]::UtcNow.AddMilliseconds($WaitMilliseconds)
    while (($backendHandle -eq [IntPtr]::Zero -or $LauncherHandle -eq [IntPtr]::Zero) -and [DateTime]::UtcNow -lt $deadline) {
        $LauncherHandle = [VocafolioTerminalNative]::FindVisibleWindow($LeftTitle)
        $backendHandle = [VocafolioTerminalNative]::FindVisibleWindow($BackendTitle)
        if ($backendHandle -eq [IntPtr]::Zero -or $LauncherHandle -eq [IntPtr]::Zero) {
            Start-Sleep -Milliseconds 100
        }
    }

    if ($LauncherHandle -eq [IntPtr]::Zero -or $backendHandle -eq [IntPtr]::Zero -or $LauncherHandle -eq $backendHandle) {
        return $false
    }

    $workingArea = [System.Windows.Forms.Screen]::FromHandle($LauncherHandle).WorkingArea
    $layout = Get-VocafolioTerminalSplit `
        -X $workingArea.X `
        -Y $workingArea.Y `
        -Width $workingArea.Width `
        -Height $workingArea.Height

    # Restore maximized windows before assigning deterministic bounds.
    $null = [VocafolioTerminalNative]::ShowWindow($LauncherHandle, 9)
    $null = [VocafolioTerminalNative]::ShowWindow($backendHandle, 9)
    $leftMoved = [VocafolioTerminalNative]::MoveWindow(
        $LauncherHandle,
        $layout.Left.X,
        $layout.Left.Y,
        $layout.Left.Width,
        $layout.Left.Height,
        $true
    )
    $rightMoved = [VocafolioTerminalNative]::MoveWindow(
        $backendHandle,
        $layout.Right.X,
        $layout.Right.Y,
        $layout.Right.Width,
        $layout.Right.Height,
        $true
    )

    return $leftMoved -and $rightMoved
}

