# Porneste tot HIT-LAB de pe un singur laptop: site-ul, telefoanele juriului (codul QR) si chatul cu ascultatorii.
# Instalarea e in README.md. Opresti totul inchizand fereastra.
# Fereastra e si paznic: daca pica serverul sau linkul public, le reporneste singura, iar codul QR de pe ecran se schimba singur.
$ErrorActionPreference = 'Continue'
$port = 8030
$root = $PSScriptRoot
$python = "$root\backend\.venv\Scripts\python.exe"
$screen = "http://localhost:$port/scena.html"
$logs = Join-Path $env:TEMP 'hitlab'
New-Item -ItemType Directory -Force $logs | Out-Null
$urlFile = Join-Path $logs 'link.txt'
$Host.UI.RawUI.WindowTitle = 'HIT-LAB: NU INCHIDE in timpul prezentarii'

if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) {
  Write-Host 'HIT-LAB e deja pornit. Deschid ecranul mare.'; Start-Process $screen; Start-Sleep 4; exit
}
$cf = @((Get-Command cloudflared -ErrorAction SilentlyContinue).Source, 'C:\Program Files (x86)\cloudflared\cloudflared.exe', 'C:\Program Files\cloudflared\cloudflared.exe') | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
foreach ($need in $python, "$root\web\dist\scena.html") { if (-not (Test-Path $need)) { Write-Host "Lipseste $need. Vezi README.md, Instalare." -ForegroundColor Red; Read-Host 'Enter ca sa inchizi'; exit 1 } }
if (-not $cf) { Write-Host 'Lipseste cloudflared: winget install Cloudflare.cloudflared' -ForegroundColor Red; Read-Host 'Enter ca sa inchizi'; exit 1 }

# laptopul nu adoarme cat timp fereastra e deschisa; un clic in fereastra nu o mai ingheata (QuickEdit oprit);
# serverul si tunelul se inchid odata cu fereastra (job cu KILL_ON_JOB_CLOSE), ca sa nu ramana pornite degeaba
Add-Type -Namespace HitLab -Name Win -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);
[DllImport("kernel32.dll")] public static extern IntPtr GetStdHandle(int n);
[DllImport("kernel32.dll")] public static extern bool GetConsoleMode(IntPtr h, out uint m);
[DllImport("kernel32.dll")] public static extern bool SetConsoleMode(IntPtr h, uint m);
[DllImport("kernel32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr CreateJobObject(IntPtr a, string n);
[DllImport("kernel32.dll")] public static extern bool SetInformationJobObject(IntPtr j, int c, byte[] i, uint l);
[DllImport("kernel32.dll")] public static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
[DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow();
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
'@
function Show-Me { [void][HitLab.Win]::ShowWindow([HitLab.Win]::GetConsoleWindow(), 9) } # porneste minimizata; se ridica singura doar daca e o problema
[void][HitLab.Win]::SetThreadExecutionState([uint32]2147483651)
$in = [HitLab.Win]::GetStdHandle(-10); $mode = [uint32]0
if ([HitLab.Win]::GetConsoleMode($in, [ref]$mode)) { [void][HitLab.Win]::SetConsoleMode($in, [uint32](($mode -band (-bnot 0x40)) -bor 0x80)) }
$job = [HitLab.Win]::CreateJobObject([IntPtr]::Zero, $null)
$info = New-Object byte[] 144; $info[17] = 0x20
[void][HitLab.Win]::SetInformationJobObject($job, 9, $info, 144)

function Say($text, $color = 'Gray') { Write-Host "$(Get-Date -Format HH:mm:ss)  $text" -ForegroundColor $color }
function Start-Part($file, $arguments, $name) {
  $p = Start-Process $file -ArgumentList $arguments -RedirectStandardError "$logs\$name.log" -RedirectStandardOutput "$logs\$name-out.log" -WindowStyle Hidden -PassThru
  [void]$p.Handle; [void][HitLab.Win]::AssignProcessToJobObject($job, $p.Handle)
  return $p
}
function Start-Server { $env:PUBLIC_URL_FILE = $urlFile; Start-Part $python "-m uvicorn main:app --app-dir `"$root\backend`" --host 127.0.0.1 --port $port --log-level warning" 'server' }
function Start-Tunnel($protocol) { Start-Part $cf "tunnel --no-autoupdate --protocol $protocol --url http://127.0.0.1:$port" 'tunel' }
function Test-Page($url) { # intreaba direct DNS-ul Cloudflare, ca sa nu conteze memoria DNS a laptopului
  $code = & curl.exe -s -o NUL -m 8 -w '%{http_code}' --doh-url https://1.1.1.1/dns-query $url 2>$null
  if ($code -ne '200' -and ((Get-Date) - $born).TotalSeconds -gt 30) { $code = & curl.exe -s -o NUL -m 8 -w '%{http_code}' $url 2>$null } # retele care blocheaza 1.1.1.1
  return $code -eq '200'
}

Remove-Item $urlFile -ErrorAction SilentlyContinue
Say 'Pornesc serverul...'
$server = Start-Server
for ($i = 0; $i -lt 90; $i++) { Start-Sleep 1; if ((& curl.exe -s -o NUL -m 3 -w '%{http_code}' "http://127.0.0.1:$port/jurat.html") -eq '200') { break } }
if ($i -ge 90) { Show-Me; Say "Serverul nu a pornit. Vezi $logs\server.log" 'Red'; Read-Host 'Enter ca sa inchizi'; exit 1 }
Say 'Serverul merge. Pornesc linkul public...'
if (-not $env:HITLAB_FARA_ECRAN) { Start-Process $screen }

$protocol = 'auto'; $tunnel = Start-Tunnel $protocol; $born = Get-Date; $url = $null; $ready = $false; $bad = 0; $down = 0
while ($true) {
  Start-Sleep 2
  if ($server.HasExited) { Say 'Serverul s-a oprit. Il repornesc.' 'Yellow'; $server = Start-Server; Start-Sleep 5 }
  elseif ((& curl.exe -s -o NUL -m 5 -w '%{http_code}' "http://127.0.0.1:$port/jurat.html") -ne '200') {
    if (++$down -ge 6) { Say 'Serverul nu mai raspunde. Il repornesc.' 'Yellow'; Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue; Start-Sleep 1; $server = Start-Server; $down = 0; Start-Sleep 5 }
    continue
  } else { $down = 0 }

  if (-not $url) {
    $m = Select-String -Path "$logs\tunel.log" -Pattern 'https://[a-z0-9]+(-[a-z0-9]+)+\.trycloudflare\.com' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($m) { $url = $m.Matches[0].Value }
  }
  $age = ((Get-Date) - $born).TotalSeconds
  $again = $tunnel.HasExited -or (-not $url -and $age -gt 40)
  if ($url -and -not $again) {
    if (Test-Page "$url/jurat.html") {
      if (-not $ready) {
        [IO.File]::WriteAllText($urlFile, $url); $ready = $true
        Say "Codul QR MERGE si duce la: $url/jurat.html" 'Green'; Say "Ecranul mare: $screen" 'Green'; Say 'NU inchide fereastra asta.'
      } elseif ($bad -ge 2) { Say 'Linkul merge din nou.' 'Green' }
      $bad = 0; Start-Sleep 5
    } else {
      $bad++
      if ($ready -and $bad -eq 2) { Say 'Linkul nu raspunde. Verific internetul...' 'Yellow' }
      # fara internet, acelasi link isi revine singur; unul nou se face doar daca internetul merge si linkul tot nu
      if ($bad -ge 12) {
        if ((& curl.exe -s -o NUL -m 6 -w '%{http_code}' https://1.1.1.1/cdn-cgi/trace) -eq '200') { $again = $true } else { Show-Me; Say 'Laptopul nu are internet. Verifica hotspotul sau Wi-Fi-ul.' 'Red' }
        $bad = 0
      }
    }
  }
  if ($again) {
    Say 'Fac un link public nou. Codul QR se schimba singur pe ecran.' 'Yellow'
    Remove-Item $urlFile -ErrorAction SilentlyContinue
    Stop-Process -Id $tunnel.Id -Force -ErrorAction SilentlyContinue; Start-Sleep 3
    $protocol = if ($protocol -eq 'auto') { 'http2' } else { 'auto' }
    $tunnel = Start-Tunnel $protocol; $born = Get-Date; $url = $null; $ready = $false; $bad = 0
  }
}
