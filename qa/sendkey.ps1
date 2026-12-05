param([int]$VirtualKey = 0x1B)

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class KeySender {
    [DllImport("user32.dll")] public static extern void keybd_event(byte virtualKey, byte scanCode, uint flags, UIntPtr extra);
}
"@
[KeySender]::keybd_event([byte]$VirtualKey, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 50
[KeySender]::keybd_event([byte]$VirtualKey, 0, 2, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 500
