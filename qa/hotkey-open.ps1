Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;

public class HotkeyTest {
    [DllImport("user32.dll")] public static extern void keybd_event(byte virtualKey, byte scanCode, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maxCount);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
}
"@

$before = [HotkeyTest]::GetForegroundWindow()
[HotkeyTest]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 60
[HotkeyTest]::keybd_event(0x56, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 60
[HotkeyTest]::keybd_event(0x56, 0, 2, [UIntPtr]::Zero)
[HotkeyTest]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 900

$after = [HotkeyTest]::GetForegroundWindow()
$text = New-Object System.Text.StringBuilder 256
[void][HotkeyTest]::GetWindowText($after, $text, 256)
"FOREGROUND_BEFORE=$before"
"FOREGROUND_AFTER=$after"
"FOREGROUND_TITLE=$($text.ToString())"
