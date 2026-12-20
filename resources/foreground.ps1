$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class Foreground {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder name, int capacity);
}
'@
while ($null -ne ($line = [Console]::ReadLine())) {
  $request = $line | ConvertFrom-Json
  $item = @{app='';title=''}
  try {
    $handle = [Foreground]::GetForegroundWindow()
    [uint32]$owner = 0
    [void][Foreground]::GetWindowThreadProcessId($handle,[ref]$owner)
    $item.own = ($owner -eq $request.owner)
    $name = (Get-Process -Id $owner).ProcessName
    $blocked = ($owner -eq 0 -or $owner -eq $request.owner -or $name -in @('LockApp','LogonUI','CredentialUIBroker','consent','Attune','electron','1Password','KeePass','Bitwarden'))
    foreach ($s in $request.exclusions) {
      if ($s -and $name.IndexOf($s,[StringComparison]::OrdinalIgnoreCase) -ge 0) { $blocked = $true }
    }
    if (!$blocked -and $handle -eq [Foreground]::GetForegroundWindow()) {
      $item.app = $name
      if ($request.titles) {
        $buffer = New-Object System.Text.StringBuilder 350
        [void][Foreground]::GetWindowText($handle,$buffer,350)
        if ($handle -eq [Foreground]::GetForegroundWindow()) { $item.title = $buffer.ToString() }
      }
    }
  } catch { $item = @{app='';title=''} }
  [Console]::WriteLine(($item | ConvertTo-Json -Compress))
}
