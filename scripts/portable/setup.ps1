param(
  [switch]$NoSeed,
  [switch]$NoBuild
)

# Priprema prenosivog foldera: kopira PostgreSQL i Node.js u vendor\,
# inicijalizuje bazu u .data\pg, pravi role i .env.local i pokrece migracije.
# Pokrece se jednom (ili automatski iz start.cmd ako nesto nedostaje).

. (Join-Path $PSScriptRoot "common.ps1")

Write-Host ""
Write-Host "=== Skolska biblioteka - priprema prenosivog foldera ===" -ForegroundColor White
Write-Host "Folder: $Root"

if (!(Test-Path (Join-Path $Root "package.json"))) {
  Fail "Ovo nije koren projekta (nema package.json)."
}

# ---------------------------------------------------------------------------
# 1. PostgreSQL binarni fajlovi u vendor\pgsql
# ---------------------------------------------------------------------------
if (!(Test-Path (Join-Path $VendorPg "bin\pg_ctl.exe"))) {
  $source = $null
  $installed = Get-ChildItem "C:\Program Files\PostgreSQL" -Directory -ErrorAction SilentlyContinue |
    Sort-Object { [int]($_.Name -replace "\D", "0") } -Descending
  foreach ($dir in $installed) {
    if (Test-Path (Join-Path $dir.FullName "bin\pg_ctl.exe")) { $source = $dir.FullName; break }
  }
  $cmd = Get-Command pg_ctl.exe -ErrorAction SilentlyContinue
  if (!$source -and $cmd) { $source = Split-Path (Split-Path $cmd.Source) }

  if (!$source) {
    Fail "PostgreSQL nije instaliran na ovom racunaru. Instaliraj PostgreSQL 17 ili kopiraj ceo folder (sa vendor\pgsql) sa druge masine."
  }

  Write-Step "Kopiram PostgreSQL u vendor\pgsql (jednokratno, ~140 MB)"
  New-Item -ItemType Directory -Force -Path $VendorPg | Out-Null
  foreach ($part in @("bin", "lib", "share")) {
    Copy-Item (Join-Path $source $part) (Join-Path $VendorPg $part) -Recurse -Force
  }
  Write-Ok "PostgreSQL je u folderu."
}

# ---------------------------------------------------------------------------
# 2. Node.js u vendor\node
# ---------------------------------------------------------------------------
if (!(Test-Path (Join-Path $VendorNode "node.exe"))) {
  $nodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
  if (!$nodeCmd) {
    Fail "Node.js nije instaliran. Instaliraj Node.js 22 ili kopiraj ceo folder (sa vendor\node) sa druge masine."
  }
  $nodeSource = Split-Path $nodeCmd.Source
  Write-Step "Kopiram Node.js u vendor\node (jednokratno, ~110 MB)"
  New-Item -ItemType Directory -Force -Path $VendorNode | Out-Null
  Copy-Item (Join-Path $nodeSource "*") $VendorNode -Recurse -Force
  Write-Ok "Node.js je u folderu."
}

$node = Get-NodeExe
$pgBin = Get-PgBin
$env:PATH = "$VendorNode;$pgBin;" + $env:PATH

Write-Ok ("Node: " + (& $node --version))
Write-Ok ("PostgreSQL: " + (& (Join-Path $pgBin "pg_ctl.exe") --version))

# ---------------------------------------------------------------------------
# 3. .env.local (tajne ostaju u folderu, nikad u git)
# ---------------------------------------------------------------------------
if (!(Test-Path $EnvFile)) {
  Write-Step "Pravim .env.local sa nasumicnim tajnama"
  Push-Location $Root
  try { & $node "scripts\generate-env.mjs" } finally { Pop-Location }
  if (!(Test-Path $EnvFile)) { Fail ".env.local nije napravljen." }
}

foreach ($name in @("JWT_PRIVATE_KEY", "JWT_PUBLIC_KEY", "FIELD_ENCRYPTION_KEY", "IP_HASH_SECRET")) {
  if ([string]::IsNullOrWhiteSpace((Get-EnvValue $name))) {
    Write-Warn "Nedostaje $name u .env.local - obrisi .env.local i pokreni setup ponovo (samo za novi folder)."
  }
}

# ---------------------------------------------------------------------------
# 4. Lokalna baza u .data\pg
# ---------------------------------------------------------------------------
if (!(Test-Path (Join-Path $DataDir "PG_VERSION"))) {
  New-Item -ItemType Directory -Force -Path $DataDir, $LogDir | Out-Null
  $superPassword = New-RandomPassword 32
  $passwordFile = Join-Path $env:TEMP ("sb-pg-" + [guid]::NewGuid().ToString("N") + ".txt")
  [System.IO.File]::WriteAllText($passwordFile, $superPassword, (New-Object System.Text.ASCIIEncoding))

  Write-Step "Inicijalizujem PostgreSQL bazu u .data\pg"
  & (Join-Path $pgBin "initdb.exe") -D $DataDir -U postgres -A scram-sha-256 --pwfile=$passwordFile --encoding=UTF8 --locale=C
  $initResult = $LASTEXITCODE
  Remove-Item $passwordFile -Force -ErrorAction SilentlyContinue
  if ($initResult -ne 0) { Fail "initdb nije uspeo." }

  Set-SuperPassword $superPassword

  $config = @"

# --- Skolska biblioteka: prenosivi folder ---
port = $Port
listen_addresses = '127.0.0.1'
max_connections = 40
shared_buffers = 256MB
logging_collector = on
log_directory = '../logs'
log_filename = 'postgres-%Y-%m-%d.log'
log_rotation_age = 1d
log_rotation_size = 10MB
"@
  [System.IO.File]::AppendAllText((Join-Path $DataDir "postgresql.conf"), $config, (New-Object System.Text.UTF8Encoding($false)))

  Start-Pg

  Write-Step "Pravim role i bazu"
  $migrationsPassword = New-RandomPassword 28
  $appPassword = New-RandomPassword 28

  Invoke-Psql -Database "postgres" -Command @"
CREATE ROLE sb_migrate LOGIN PASSWORD '$migrationsPassword';
CREATE ROLE sb_app LOGIN PASSWORD '$appPassword';
"@
  Invoke-Psql -Database "postgres" -Command "CREATE DATABASE $DbName;"
  Invoke-Psql -Database "postgres" -Command @"
GRANT CONNECT ON DATABASE $DbName TO sb_migrate, sb_app;
GRANT CREATE ON DATABASE $DbName TO sb_migrate;
"@
  Invoke-Psql -Database $DbName -Command @"
GRANT USAGE, CREATE ON SCHEMA public TO sb_migrate;
GRANT USAGE ON SCHEMA public TO sb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE sb_migrate IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE sb_migrate IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO sb_app;
"@

  Set-EnvValue "DATABASE_URL" "postgres://sb_app:$appPassword@127.0.0.1:$Port/$DbName"
  Set-EnvValue "DATABASE_URL_MIGRATIONS" "postgres://sb_migrate:$migrationsPassword@127.0.0.1:$Port/$DbName"
  Set-EnvValue "DB_SSL" "false"
  Set-EnvValue "APP_URL" "http://localhost:$AppPort"

  Write-Ok "Baza je napravljena (podaci ostaju u .data\pg)."
} else {
  Start-Pg
  Write-Ok "Postojeca baza u .data\pg je pronadjena."
}

# ---------------------------------------------------------------------------
# 5. Migracije
# ---------------------------------------------------------------------------
Write-Step "Primenjujem migracije"
$env:DATABASE_URL = Get-EnvValue "DATABASE_URL"
$env:DATABASE_URL_MIGRATIONS = Get-EnvValue "DATABASE_URL_MIGRATIONS"
Push-Location $Root
try {
  & $node "--import" "tsx" "db/migrate.ts"
  if ($LASTEXITCODE -ne 0) { Fail "Migracije nisu uspele." }
} finally {
  Pop-Location
}
Write-Ok "Migracije su primenjene."

# ---------------------------------------------------------------------------
# 6. Prvi podaci: uvoz postojece baze ili pocetni seed
# ---------------------------------------------------------------------------
if (!$NoSeed) {
  $env:PGPASSWORD = Get-SuperPassword
  $userCount = (& (Join-Path $pgBin "psql.exe") -h 127.0.0.1 -p $Port -U postgres -d $DbName -tA -c "SELECT count(*) FROM users;").Trim()
  $importDump = Join-Path $DataRoot "import.dump"

  if ($userCount -ne "0") {
    Write-Ok "Baza vec ima $userCount korisnika - uvoz/seed preskocen."
  } elseif (Test-Path $importDump) {
    Write-Step "Baza je prazna - uvezim postojece podatke iz .data\import.dump"
    & (Join-Path $pgBin "pg_restore.exe") -h 127.0.0.1 -p $Port -U postgres -d $DbName `
      --data-only --disable-triggers --no-owner --no-privileges --single-transaction $importDump
    if ($LASTEXITCODE -ne 0) { Fail "Uvoz podataka nije uspeo." }

    # Posle uvoza ponovo primenjujemo migracije: idempotentne su i vracaju
    # tacna prava (ukljucujuci append-only audit_logs).
    Push-Location $Root
    try {
      & $node "--import" "tsx" "db/migrate.ts"
      if ($LASTEXITCODE -ne 0) { Fail "Migracije posle uvoza nisu uspele." }
    } finally {
      Pop-Location
    }
    $userCount = (& (Join-Path $pgBin "psql.exe") -h 127.0.0.1 -p $Port -U postgres -d $DbName -tA -c "SELECT count(*) FROM users;").Trim()
    $bookCount = (& (Join-Path $pgBin "psql.exe") -h 127.0.0.1 -p $Port -U postgres -d $DbName -tA -c "SELECT count(*) FROM books;").Trim()
    Write-Ok "Uvezeno: $userCount korisnika, $bookCount knjiga."
    Write-Warn "Lozinke su iste kao u staroj bazi. Ako je potreban cist pocetak, obrisi .data\pg pa pokreni setup bez import.dump."
  } else {
    Write-Step "Baza je prazna - ubacujem pocetne podatke (db/seed.ts)"
    Push-Location $Root
    try {
      & $node "--env-file-if-exists=.env.local" "--import" "tsx" "db/seed.ts"
      if ($LASTEXITCODE -ne 0) { Fail "Seed nije uspeo." }
      Write-Warn "Pocetne lozinke su u db/seed.ts. Promeni ih odmah posle prve prijave!"
    } finally {
      Pop-Location
    }
  }
}

# ---------------------------------------------------------------------------
# 7. Produkcijski build (jednokratno, posle svake izmene koda)
# ---------------------------------------------------------------------------
if (!$NoBuild) {
  Write-Step "Pravim build (prvi put traje 1-3 minuta)"
  Push-Location $Root
  try {
    & $node "node_modules\next\dist\bin\next" build
    if ($LASTEXITCODE -ne 0) { Fail "Build nije uspeo." }
  } finally {
    Pop-Location
  }
  Write-Ok "Build je gotov."
}

Write-Host ""
Write-Host "=== Priprema je gotova ===" -ForegroundColor Green
Write-Host "Pokreni sajt sa: start.cmd  (ili dvoklik na start.cmd)"
Write-Host "Adresa: http://localhost:$AppPort"
Write-Host "Baza i svi podaci su u: .data\pg"
Write-Host "Za kopiranje na drugi racunar: zaustavi sajt (stop.cmd) pa kopiraj ceo folder."
