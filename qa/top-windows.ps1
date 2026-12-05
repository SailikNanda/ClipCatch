Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class TopWindows {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maxCount);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hWnd, int index);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@
$rows = New-Object System.Collections.Generic.List[object]
$callback = [TopWindows+EnumWindowsProc]{
    param($hwnd, $lparam)
    if (-not [TopWindows]::IsWindowVisible($hwnd)) { return $true }
    $windowPid = [uint32]0
    [void][TopWindows]::GetWindowThreadProcessId($hwnd, [ref]$windowPid)
    $title = New-Object System.Text.StringBuilder 256
    [void][TopWindows]::GetWindowText($hwnd, $title, 256)
    if ($title.Length -eq 0) { return $true }
    $rect = New-Object TopWindows+RECT
    [void][TopWindows]::GetWindowRect($hwnd, [ref]$rect)
    $exStyle = [TopWindows]::GetWindowLong($hwnd, -20)
    $proc = Get-Process -Id $windowPid -ErrorAction SilentlyContinue
    $rows.Add([pscustomobject]@{
        Handle = $hwnd
        Process = if ($proc) { $proc.ProcessName } else { "$windowPid" }
        Topmost = (($exStyle -band 0x8) -ne 0)
        Title = $title.ToString()
        Left = $rect.Left
        Top = $rect.Top
        Width = $rect.Right - $rect.Left
        Height = $rect.Bottom - $rect.Top
    })
    return $true
}
[void][TopWindows]::EnumWindows($callback, [IntPtr]::Zero)
"FOREGROUND=" + [TopWindows]::GetForegroundWindow()
$rows | Select-Object -First 20 | Format-Table -AutoSize
