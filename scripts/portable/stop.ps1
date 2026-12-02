# Zaustavlja sajt i bazu pokrenute iz ovog foldera. Podaci ostaju u .data\pg.

. (Join-Path $PSScriptRoot "common.ps1")

Write-Host ""
Write-Host "=== Skolska biblioteka - zaustavljanje ===" -ForegroundColor White

$pidFile = Join-Path $DataRoot "app.pid"
$appPid = $null
if (Test-Path $pidFile) { $appPid = (Get-Content $pidFile -Raw).Trim() }

if ($appPid) {
  $proc = Get-Process -Id $appPid -ErrorAction SilentlyContinue
  if ($proc) {
    Write-Step "Zaustavljam sajt (PID $appPid)"
    Stop-Process -Id $appPid -Force
    Write-Ok "Sajt je zaustavljen."
  } else {
    Write-Ok "Sajt vec nije pokrenut."
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
} else {
  # Nema pid fajla - zaustavi samo proces koji drzi port ako je Next.js iz ovog foldera.
  $conn = Get-NetTCPConnection -LocalPort $AppPort -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($conn) {
    $proc = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -eq "node") {
      Write-Step "Zaustavljam node na portu $AppPort (PID $($proc.Id))"
      Stop-Process -Id $proc.Id -Force
      Write-Ok "Sajt je zaustavljen."
    } else {
      Write-Warn "Port $AppPort drzi $($proc.ProcessName) (PID $($conn.OwningProcess)) - ne diram ga."
    }
  } else {
    Write-Ok "Sajt nije pokrenut."
  }
}

Stop-Pg

Write-Host ""
Write-Host "Sve je zaustavljeno. Podaci su sacuvani u .data\pg." -ForegroundColor Green
