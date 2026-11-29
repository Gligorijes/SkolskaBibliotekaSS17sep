#!/bin/sh
# Automatski pg_dump backup sa rotacijom i integritetnom proverom.
#
# Režimi:
#   backup.sh once   – jedna kopija (za ručno pokretanje / cron)
#   backup.sh loop   – kopija odmah, pa svakih BACKUP_INTERVAL_SECONDS (default 86400)
#
# Promenljive:
#   PGHOST, PGUSER, PGPASSWORD, PGDATABASE – standardne PostgreSQL promenljive
#   BACKUP_DIR              – direktorijum za kopije (default /backups)
#   BACKUP_RETENTION_DAYS   – koliko dana čuvati kopije, uključujući mesečne (default 35)
#   BACKUP_MONTHLY_KEEP     – broj poslednjih mesečnih kopija (default 1)
#   BACKUP_INTERVAL_SECONDS – interval u loop režimu (default 86400)
#   ALERT_WEBHOOK_URL       – opciono: obaveštenje o neuspeloj kopiji
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-35}"
MONTHLY_KEEP="${BACKUP_MONTHLY_KEEP:-1}"
INTERVAL="${BACKUP_INTERVAL_SECONDS:-86400}"
DB="${PGDATABASE:-biblioteka}"
LOCK_DIR="${BACKUP_DIR}/.backup.lock"
HEARTBEAT="${BACKUP_DIR}/backup.ok"

mkdir -p "$BACKUP_DIR/daily" "$BACKUP_DIR/monthly"

alert() {
  if [ -n "${ALERT_WEBHOOK_URL:-}" ] && command -v curl >/dev/null 2>&1; then
    curl -fsS -m 10 -H 'Content-Type: application/json' \
      -d "{\"text\":\"Backup baze $DB: $1\"}" "$ALERT_WEBHOOK_URL" >/dev/null 2>&1 || true
  fi
}

backup_once() {
  ts="$(date +%Y-%m-%d_%H%M%S)"
  out="$BACKUP_DIR/daily/${DB}_${ts}.dump"
  echo "→ pg_dump $DB -> $out"
  pg_dump -Fc -f "$out"

  # Provera da je dump čitljiv (ne samo da fajl postoji).
  if ! pg_restore --list "$out" >/dev/null 2>&1; then
    echo "✗ Backup nije ispravan: $out" >&2
    rm -f "$out"
    alert "dump nije čitljiv"
    return 1
  fi

  # SHA-256 za proveru integriteta (dnevna i mesečna kopija).
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$out" > "$out.sha256"
  fi

  if [ "$(date +%d)" = "01" ]; then
    monthly="$BACKUP_DIR/monthly/${DB}_$(date +%Y-%m).dump"
    cp "$out" "$monthly"
    if command -v sha256sum >/dev/null 2>&1; then
      sha256sum "$monthly" > "$monthly.sha256"
    fi
  fi

  # Rotacija: sve kopije (dnevne i mesečne) se brišu posle 35 dana.
  find "$BACKUP_DIR/daily" "$BACKUP_DIR/monthly" -type f -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true

  # Dodatno ograničenje broja mesečnih kopija (checksum se briše zajedno sa dump-om).
  count="$(find "$BACKUP_DIR/monthly" -type f -name '*.dump' | wc -l | tr -d ' ')"
  if [ "$count" -gt "$MONTHLY_KEEP" ]; then
    find "$BACKUP_DIR/monthly" -type f -name '*.dump' | sort | head -n $((count - MONTHLY_KEEP)) | while read -r old; do
      rm -f "$old" "$old.sha256"
    done
  fi

  date -u +%Y-%m-%dT%H:%M:%SZ > "$HEARTBEAT"
  echo "✓ Backup završen: $out"
}

# Sprečava preklapanje ručnog i povremenog pokretanja (mkdir je atomaran).
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  echo "✗ Backup već traje (lock: $LOCK_DIR)" >&2
  exit 1
fi
trap 'rmdir "$LOCK_DIR" 2>/dev/null || true' EXIT INT TERM

failures=0
case "${1:-once}" in
  once)
    backup_once || { failures=$((failures + 1)); rm -f "$HEARTBEAT"; exit 1; }
    ;;
  loop)
    while true; do
      if backup_once; then
        failures=0
      else
        failures=$((failures + 1))
        echo "✗ Backup nije uspeo ($failures uzastopno); pokušavam ponovo za $INTERVAL s." >&2
        rm -f "$HEARTBEAT"
        alert "neuspešnih pokušaja: $failures"
      fi
      sleep "$INTERVAL"
    done
    ;;
  *)
    echo "Upotreba: $0 [once|loop]" >&2
    exit 1
    ;;
esac
