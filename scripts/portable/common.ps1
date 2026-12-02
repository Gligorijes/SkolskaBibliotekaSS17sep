# Zajednicke funkcije za prenosivi ("sve u jednom folderu") rezim rada.
# Sve putanje su relativne u odnosu na koren projekta, tako da se ceo folder
# moze kopirati na drugi Windows racunar bez instaliranja baze ili Node.js.

$ErrorActionPreference = "Stop"

$script:Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$script:DataRoot = Join-Path $Root ".data"
$script:DataDir = Join-Path $DataRoot "pg"
$script:LogDir = Join-Path $DataRoot "logs"
$script:BackupDir = Join-Path $Root "backups"
$script:VendorPg = Join-Path $Root "vendor\pgsql"
$script:VendorNode = Join-Path $Root "vendor\node"
$script:EnvFile = Join-Path $Root ".env.local"
$script:Port = 55432
$script:DbName = "biblioteka"
$script:AppRole = "sb_app"
$script:MigrateRole = "sb_migrate"
$script:AppPort = 3000

function Write-Step([string]$Message) {
  Write-Host ""
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Ok([string]$Message) {
  Write-Host "OK  $Message" -ForegroundColor Green
}

function Write-Warn([string]$Message) {
  Write-Host "!   $Message" -ForegroundColor Yellow
}

function Fail([string]$Message) {
  Write-Host ""
  Write-Host "GRESKA: $Message" -ForegroundColor Red
  exit 1
}

function Get-PgBin {
  $vendored = Join-Path $VendorPg "bin"
  if (Test-Path (Join-Path $vendored "pg_ctl.exe")) { return $vendored }

  $installed = Get-ChildItem "C:\Program Files\PostgreSQL" -Directory -ErrorAction SilentlyContinue |
    Sort-Object { [int]($_.Name -replace "\D", "0") } -Descending
  foreach ($dir in $installed) {
    $candidate = Join-Path $dir.FullName "bin"
    if (Test-Path (Join-Path $candidate "pg_ctl.exe")) { return $candidate }
  }

  $cmd = Get-Command pg_ctl.exe -ErrorAction SilentlyContinue
  if ($cmd) { return (Split-Path $cmd.Source) }

  Fail "PostgreSQL nije pronadjen. Pokreni setup.cmd na racunaru na kom je PostgreSQL 17 instaliran, ili kopiraj ceo folder (sa vendor\pgsql) sa druge masine."
}

function Get-NodeExe {
  $vendored = Join-Path $VendorNode "node.exe"
  if (Test-Path $vendored) { return $vendored }

  $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }

  Fail "Node.js nije pronadjen. Pokreni setup.cmd na racunaru na kom je Node.js instaliran, ili kopiraj ceo folder (sa vendor\node) sa druge masine."
}

function Get-EnvValue([string]$Name) {
  if (!(Test-Path $EnvFile)) { return $null }
  $pattern = "^" + [regex]::Escape($Name) + "="
  $line = Get-Content -LiteralPath $EnvFile -ErrorAction SilentlyContinue |
    Where-Object { $_ -match $pattern } | Select-Object -First 1
  if (!$line) { return $null }
  return ($line -replace $pattern, "").Trim().Trim('"')
}

function Set-EnvValue([string]$Name, [string]$Value) {
  if (!(Test-Path $EnvFile)) { return }
  $pattern = "^" + [regex]::Escape($Name) + "="
  $lines = @(Get-Content -LiteralPath $EnvFile)
  $found = $false
  $updated = foreach ($line in $lines) {
    if ($line -match $pattern) {
      $found = $true
      "$Name=$Value"
    } else {
      $line
    }
  }
  if (!$found) { $updated += "$Name=$Value" }
  $utf8 = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllLines($EnvFile, $updated, $utf8)
}

function New-RandomPassword([int]$Length = 28) {
  $chars = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  $bytes = New-Object byte[] $Length
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $rng.Dispose()
  -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

function Get-SuperPassword {
  $file = Join-Path $DataRoot "superuser.pw"
  if (!(Test-Path $file)) { return $null }
  return (Get-Content -LiteralPath $file -Raw).Trim()
}

function Set-SuperPassword([string]$Password) {
  New-Item -ItemType Directory -Force -Path $DataRoot | Out-Null
  $file = Join-Path $DataRoot "superuser.pw"
  [System.IO.File]::WriteAllText($file, $Password, (New-Object System.Text.UTF8Encoding($false)))
  try {
    & icacls.exe $file /inheritance:r /grant:r "$($env:USERNAME):(R,W)" | Out-Null
  } catch {
    Write-Warn "Nije moguce postaviti ACL na .data\superuser.pw (nastavljam)."
  }
}

function Test-PgReady {
  $bin = Get-PgBin
  & (Join-Path $bin "pg_isready.exe") -h 127.0.0.1 -p $Port -q 2>$null
  return ($LASTEXITCODE -eq 0)
}

function Start-Pg {
  if (Test-PgReady) { return }
  if (!(Test-Path (Join-Path $DataDir "PG_VERSION"))) {
    Fail "Baza nije inicijalizovana. Pokreni setup.cmd."
  }
  $bin = Get-PgBin
  New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
  $log = Join-Path $LogDir "pg_ctl.log"
  Write-Step "Pokrecem PostgreSQL iz foldera (.data\pg, port $Port)"
  # Port se nalazi u postgresql.conf (upisuje ga setup), pa pg_ctl ne dobija -o.
  # Start-Process sa jednim stringom argumenata cuva putanje sa razmacima.
  $argLine = '-D "{0}" -l "{1}" -w start' -f $DataDir, $log
  # Ne koristimo -Wait: pg_ctl pokrece postgres kao potomka koji ostaje da radi,
  # pa bi -Wait cekao zauvek. Umesto toga cekamo da baza prihvati konekcije.
  $proc = Start-Process -FilePath (Join-Path $bin "pg_ctl.exe") -ArgumentList $argLine `
    -NoNewWindow -PassThru `
    -RedirectStandardOutput (Join-Path $LogDir "pg_ctl.out") `
    -RedirectStandardError (Join-Path $LogDir "pg_ctl.err")

  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Milliseconds 250
    if (Test-PgReady) { $ready = $true; break }
    if ($proc.HasExited -and $proc.ExitCode -ne 0) { break }
  }
  if (!$ready) {
    Fail "PostgreSQL nije pokrenut. Pogledaj $log i .data\logs\pg_ctl.err"
  }
  Write-Ok "PostgreSQL radi na 127.0.0.1:$Port"
}

function Stop-Pg {
  if (!(Test-PgReady)) {
    Write-Ok "PostgreSQL vec nije pokrenut."
    return
  }
  $bin = Get-PgBin
  Write-Step "Zaustavljam PostgreSQL"
  $argLine = '-D "{0}" -m fast -w stop' -f $DataDir
  $proc = Start-Process -FilePath (Join-Path $bin "pg_ctl.exe") -ArgumentList $argLine `
    -NoNewWindow -Wait -PassThru `
    -RedirectStandardOutput (Join-Path $LogDir "pg_stop.out") `
    -RedirectStandardError (Join-Path $LogDir "pg_stop.err")
  if ($proc.ExitCode -ne 0) { Fail "PostgreSQL nije zaustavljen. Pogledaj .data\logs\pg_stop.err" }
  Write-Ok "PostgreSQL je zaustavljen."
}

function Invoke-Psql {
  param(
    [string]$Command,
    [string]$Database = "postgres",
    [string]$User = "postgres",
    [string]$Password = (Get-SuperPassword)
  )
  $bin = Get-PgBin
  $old = $env:PGPASSWORD
  $env:PGPASSWORD = $Password
  try {
    & (Join-Path $bin "psql.exe") -h 127.0.0.1 -p $Port -U $User -d $Database -v ON_ERROR_STOP=1 -q -c $Command
    if ($LASTEXITCODE -ne 0) { Fail "psql nije uspeo: $Command" }
  } finally {
    $env:PGPASSWORD = $old
  }
}

function Test-AppPortBusy {
  $conn = Get-NetTCPConnection -LocalPort $AppPort -State Listen -ErrorAction SilentlyContinue
  return [bool]$conn
}

function Open-App {
  try { Start-Process "http://localhost:$AppPort" | Out-Null } catch { }
}
