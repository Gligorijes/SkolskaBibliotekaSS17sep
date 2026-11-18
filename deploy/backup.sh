#!/bin/sh
# Automatski pg_dump backup sa rotacijom.
#
# Režimi:
#   backup.sh once   – jedna kopija (za ručno pokretanje / cron)
#   backup.sh loop   – kopija odmah, pa svakih BACKUP_INTERVAL_SECONDS (default 86400)
#
# Promenljive:
#   PGHOST, PGUSER, PGPASSWORD, PGDATABASE – standardne PostgreSQL promenljive
#   BACKUP_DIR              – direktorijum za kopije (default /backups)
#   BACKUP_RETENTION_DAYS   – koliko dana čuvati dnevne kopije (default 30)
#   BACKUP_MONTHLY_KEEP     – koliko mesečnih kopija čuvati (default 12)
#   BACKUP_INTERVAL_SECONDS – interval u loop režimu (default 86400)
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
MONTHLY_KEEP="${BACKUP_MONTHLY_KEEP:-12}"
INTERVAL="${BACKUP_INTERVAL_SECONDS:-86400}"
DB="${PGDATABASE:-biblioteka}"

mkdir -p "$BACKUP_DIR/daily" "$BACKUP_DIR/monthly"

backup_once() {
  ts="$(date +%Y-%m-%d_%H%M%S)"
  out="$BACKUP_DIR/daily/${DB}_${ts}.dump"
  echo "→ pg_dump $DB -> $out"
  pg_dump -Fc -f "$out"

  # Provera da je dump čitljiv (ne samo da fajl postoji).
  if ! pg_restore --list "$out" >/dev/null 2>&1; then
    echo "✗ Backup nije ispravan: $out" >&2
    rm -f "$out"
    return 1
  fi

  # SHA-256 za proveru integriteta.
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$out" > "$out.sha256"
  fi

  # Mesečna kopija prvog dana u mesecu.
  if [ "$(date +%d)" = "01" ]; then
    cp "$out" "$BACKUP_DIR/monthly/${DB}_$(date +%Y-%m).dump"
  fi

  # Rotacija dnevnih kopija.
  find "$BACKUP_DIR/daily" -type f -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true

  # Rotacija mesečnih kopija (zadrži poslednjih N).
  count="$(find "$BACKUP_DIR/monthly" -type f -name '*.dump' | wc -l | tr -d ' ')"
  if [ "$count" -gt "$MONTHLY_KEEP" ]; then
    find "$BACKUP_DIR/monthly" -type f -name '*.dump' | sort | head -n $((count - MONTHLY_KEEP)) | while read -r old; do
      rm -f "$old" "$old.sha256"
    done
  fi

  echo "✓ Backup završen: $out"
}

case "${1:-once}" in
  once)
    backup_once
    ;;
  loop)
    while true; do
      backup_once || echo "✗ Backup nije uspeo; pokušavam ponovo za $INTERVAL s." >&2
      sleep "$INTERVAL"
    done
    ;;
  *)
    echo "Upotreba: $0 [once|loop]" >&2
    exit 1
    ;;
esac
