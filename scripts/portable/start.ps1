param(
  [switch]$Rebuild,
  [switch]$NoBrowser
)

# Pokrece sajt u prenosivom rezimu: baza iz .data\pg, Node.js iz vendor\node.
# Ako folder jos nije pripremljen, automatski pokrece setup.ps1.

. (Join-Path $PSScriptRoot "common.ps1")

Write-Host ""
Write-Host "=== Skolska biblioteka ===" -ForegroundColor White
Write-Host "Folder: $Root"

if (!(Test-Path (Join-Path $Root "package.json"))) {
  Fail "Ovo nije koren projekta (nema package.json)."
}

# Prvi start u novom folderu - pripremi sve sto nedostaje.
if (!(Test-Path (Join-Path $DataDir "PG_VERSION")) -or !(Test-Path $EnvFile)) {
  Write-Warn "Folder jos nije pripremljen - pokrecem setup.ps1"
  & (Join-Path $PSScriptRoot "setup.ps1")
  if ($LASTEXITCODE -ne 0) { Fail "Priprema nije uspela." }
}

$node = Get-NodeExe
$pgBin = Get-PgBin
$env:PATH = "$VendorNode;$pgBin;" + $env:PATH

Start-Pg

# Build postoji? Ako ne, ili je trazen -Rebuild, napravi ga.
if ($Rebuild -or !(Test-Path (Join-Path $Root ".next\BUILD_ID"))) {
  if (Test-AppPortBusy) {
    Fail "Sajt vec radi na portu $AppPort. Zaustavi ga sa stop.cmd pa pokreni build."
  }
  Write-Step "Pravim produkcijski build (traje 1-3 minuta)"
  Push-Location $Root
  try {
    & $node "node_modules\next\dist\bin\next" build
    if ($LASTEXITCODE -ne 0) { Fail "Build nije uspeo." }
  } finally {
    Pop-Location
  }
  Write-Ok "Build je gotov."
}

if (Test-AppPortBusy) {
  $owner = (Get-NetTCPConnection -LocalPort $AppPort -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1).OwningProcess
  if ($owner -eq (Get-Content (Join-Path $DataRoot "app.pid") -ErrorAction SilentlyContinue)) {
    Write-Ok "Sajt je vec pokrenut: http://localhost:$AppPort"
    if (!$NoBrowser) { Open-App }
    exit 0
  }
  Fail "Port $AppPort je zauzet (PID $owner). Zaustavi program koji ga koristi ili pokreni stop.cmd."
}

Write-Step "Pokrecem sajt na http://localhost:$AppPort"
Write-Host "Ostavi ovaj prozor otvoren. Zaustavljanje: Ctrl+C ili stop.cmd" -ForegroundColor Yellow
Write-Host ""

Push-Location $Root
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $node
$psi.Arguments = "`"node_modules\next\dist\bin\next`" start -p $AppPort"
$psi.WorkingDirectory = $Root
$psi.UseShellExecute = $false
$psi.EnvironmentVariables["PATH"] = "$VendorNode;$pgBin;" + $env:PATH
$proc = [System.Diagnostics.Process]::Start($psi)
[System.IO.File]::WriteAllText((Join-Path $DataRoot "app.pid"), [string]$proc.Id)

# Sacekaj da sajt odgovori pa otvori pregledac.
$ready = $false
for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Milliseconds 500
  try {
    $r = Invoke-WebRequest -Uri "http://localhost:$AppPort/api/health" -UseBasicParsing -TimeoutSec 2
    if ($r.StatusCode -eq 200) { $ready = $true; break }
  } catch { }
  if ($proc.HasExited) { break }
}

if ($ready) {
  Write-Ok "Sajt radi: http://localhost:$AppPort"
  if (!$NoBrowser) { Open-App }
} else {
  Write-Warn "Sajt nije odgovorio u prvih 30 sekundi - proveri ispis ispod."
}

# Ctrl+C zaustavlja sajt (Next.js izlazi sam). Baza ostaje da radi da bi
# sledeci start bio brz; stop.cmd zaustavlja i bazu.
$proc.WaitForExit()
$code = $proc.ExitCode
Remove-Item (Join-Path $DataRoot "app.pid") -Force -ErrorAction SilentlyContinue
Pop-Location

Write-Host ""
Write-Warn "Sajt je zaustavljen (izlazni kod $code). Baza ostaje u .data\pg."
Write-Host "Pokreni ponovo sa start.cmd. Za potpuno zaustavljanje baze: stop.cmd"
