# Pornește HIT-LAB cu o adresă publică, ca jurații să poată intra de pe orice telefon și orice rețea.
# Folosire (în PowerShell, din folderul juriu):   powershell -ExecutionPolicy Bypass -File .\porneste-public.ps1
# Ai nevoie de Node.js și de cloudflared (winget install Cloudflare.cloudflared).
# Oprești totul cu Ctrl+C. Adresa publică se schimbă la fiecare pornire; codul QR se actualizează singur.

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$cf = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $cf) { $cf = 'C:\Program Files (x86)\cloudflared\cloudflared.exe' }
if (-not (Test-Path $cf)) { Write-Host 'Lipsește cloudflared. Instalează-l cu: winget install Cloudflare.cloudflared'; exit 1 }
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }

# 1) tunelul public
$log = Join-Path $env:TEMP 'hitlab-tunel.log'
Remove-Item $log -ErrorAction SilentlyContinue
$tunel = Start-Process $cf -ArgumentList 'tunnel --no-autoupdate --url http://localhost:3000' -RedirectStandardError $log -WindowStyle Hidden -PassThru
$url = $null
for ($i = 0; $i -lt 60 -and -not $url; $i++) {
  Start-Sleep 1
  if (Test-Path $log) {
    $m = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
    if ($m) { $url = $m.Matches[0].Value }
  }
}
if (-not $url) { Write-Host 'Nu am putut porni tunelul. Verifică internetul și încearcă din nou.'; Stop-Process $tunel -ErrorAction SilentlyContinue; exit 1 }

# 2) cheia de admin: doar cine o are poate porni simularea sau șterge jurații
if (-not $env:ADMIN_KEY) { $env:ADMIN_KEY = -join ((48..57) + (97..122) | Get-Random -Count 12 | ForEach-Object { [char]$_ }) }
$env:PUBLIC_URL = $url
$ecran = "http://localhost:3000/?key=$($env:ADMIN_KEY)"

Write-Host ''
Write-Host "Adresa publică (în codul QR): $url/jurat.html"
Write-Host "Ecranul mare (cu cheia de admin): $ecran"
Write-Host 'Oprești totul cu Ctrl+C.'
Write-Host ''

# 3) deschidem ecranul mare după ce pornește serverul
Start-Process powershell -WindowStyle Hidden -ArgumentList "-NoProfile -Command Start-Sleep 2; Start-Process '$ecran'"

# 4) serverul (rulează până la Ctrl+C), apoi închidem și tunelul
try { & $node server.js }
finally { Stop-Process $tunel -ErrorAction SilentlyContinue }
