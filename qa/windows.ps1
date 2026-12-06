Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;

public class WinEnum {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maxCount);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder text, int maxCount);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

$pidTarget = (Get-Process clipcatch | Where-Object { $_.MainWindowTitle -ne "" } | Select-Object -First 1).Id
$rows = New-Object System.Collections.Generic.List[object]
$callback = [WinEnum+EnumWindowsProc]{
    param($hwnd, $lparam)
    $windowPid = [uint32]0
    [void][WinEnum]::GetWindowThreadProcessId($hwnd, [ref]$windowPid)
    if ($windowPid -eq $pidTarget) {
        $title = New-Object System.Text.StringBuilder 256
        [void][WinEnum]::GetWindowText($hwnd, $title, 256)
        $class = New-Object System.Text.StringBuilder 256
        [void][WinEnum]::GetClassName($hwnd, $class, 256)
        $rect = New-Object WinEnum+RECT
        [void][WinEnum]::GetWindowRect($hwnd, [ref]$rect)
        $rows.Add([pscustomobject]@{
            Handle = $hwnd
            Visible = [WinEnum]::IsWindowVisible($hwnd)
            Minimized = [WinEnum]::IsIconic($hwnd)
            Title = $title.ToString()
            Class = $class.ToString()
            Left = $rect.Left
            Top = $rect.Top
            Width = $rect.Right - $rect.Left
            Height = $rect.Bottom - $rect.Top
        })
    }
    return $true
}
[void][WinEnum]::EnumWindows($callback, [IntPtr]::Zero)
$rows | Where-Object { $_.Title -ne "" } | Format-Table -AutoSize
