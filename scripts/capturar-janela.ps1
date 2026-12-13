# Salva um PNG da janela de um processo (inclui o conteúdo do WebView2).
# Uso: powershell -File scripts/capturar-janela.ps1 <PID> <saida.png>
param([int]$ProcId, [string]$Out)
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class W { [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
[DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
[DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out R r, int s);
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
public struct R { public int L,T,Rt,B; } }
"@
[W]::SetProcessDPIAware() | Out-Null
$h = (Get-Process -Id $ProcId).MainWindowHandle
$r = New-Object W+R; [W]::GetWindowRect($h, [ref]$r) | Out-Null
$f = New-Object W+R; [W]::DwmGetWindowAttribute($h, 9, [ref]$f, 16) | Out-Null
$bmp = New-Object System.Drawing.Bitmap ($r.Rt-$r.L), ($r.B-$r.T)
$g = [System.Drawing.Graphics]::FromImage($bmp); $dc = $g.GetHdc()
[W]::PrintWindow($h, $dc, 2) | Out-Null; $g.ReleaseHdc($dc); $g.Dispose()
$crop = New-Object System.Drawing.Rectangle ($f.L-$r.L), ($f.T-$r.T), ($f.Rt-$f.L), ($f.B-$f.T)
$c = $bmp.Clone($crop, $bmp.PixelFormat); $c.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
"$($c.Width)x$($c.Height)"
