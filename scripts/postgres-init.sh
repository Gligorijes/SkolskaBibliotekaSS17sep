#!/bin/sh
# Inicijalizacija baze u Docker kontejneru (izvršava se samo pri prvom pokretanju).
# Lozinke se čitaju iz okruženja (POSTGRES_PASSWORD, APP_PASSWORD, MIGRATIONS_PASSWORD).
set -eu

: "${MIGRATIONS_PASSWORD:?MIGRATIONS_PASSWORD nije postavljen}"
: "${APP_PASSWORD:?APP_PASSWORD nije postavljen}"

psql -v ON_ERROR_STOP=1 \
  -v mig_pw="$MIGRATIONS_PASSWORD" \
  -v app_pw="$APP_PASSWORD" \
  -v dbname="$POSTGRES_DB" \
  --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'EOSQL'
CREATE ROLE sb_migrate LOGIN PASSWORD :'mig_pw';
CREATE ROLE sb_app LOGIN PASSWORD :'app_pw';

GRANT CONNECT ON DATABASE :"dbname" TO sb_migrate, sb_app;
-- Drizzle kreira šemu `drizzle`, a pg_trgm se instalira kao trusted ekstenzija;
-- oboje zahteva CREATE pravo na nivou baze, ne samo na šemi public.
GRANT CREATE ON DATABASE :"dbname" TO sb_migrate;
GRANT USAGE, CREATE ON SCHEMA public TO sb_migrate;
GRANT USAGE ON SCHEMA public TO sb_app;

-- DEFAULT PRIVILEGES važe isključivo za tabele koje kreira sb_migrate;
-- migrate.ts dodatno dodeljuje prava po tabeli i oduzima audit upise.
ALTER DEFAULT PRIVILEGES FOR ROLE sb_migrate IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE sb_migrate IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO sb_app;

DO $$
BEGIN
  IF to_regclass('public.audit_logs') IS NOT NULL THEN
    REVOKE UPDATE, DELETE ON public.audit_logs FROM sb_app;
  END IF;
END $$;
EOSQL

echo "→ Role sb_migrate i sb_app su kreirane."
