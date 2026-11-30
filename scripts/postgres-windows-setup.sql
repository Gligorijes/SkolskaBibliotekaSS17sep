-- Inicijalizacija PRODUKCIJSKE baze na lokalnom Windows računaru.
-- Pokrenuti kao PostgreSQL superuser, sa sopstvenim lozinkama:
--   psql -U postgres -v mig_pw="JakaMigracionaLozinka" -v app_pw="JakaAplikacionaLozinka" -f scripts/postgres-windows-setup.sql
--
-- Lozinke se ne čuvaju u repozitorijumu. Role i prava su isti kao u Docker
-- varijanti: sb_migrate ima DDL, sb_app samo DML i nema UPDATE/DELETE nad
-- audit_logs (to se posle migracija oduzima u db/migrate.ts).

CREATE DATABASE biblioteka;

CREATE ROLE sb_migrate LOGIN PASSWORD :'mig_pw';
CREATE ROLE sb_app LOGIN PASSWORD :'app_pw';

GRANT CONNECT ON DATABASE biblioteka TO sb_migrate, sb_app;
-- Drizzle kreira šemu `drizzle`, a pg_trgm se instalira kao trusted ekstenzija.
GRANT CREATE ON DATABASE biblioteka TO sb_migrate;

\connect biblioteka

GRANT USAGE, CREATE ON SCHEMA public TO sb_migrate;
GRANT USAGE ON SCHEMA public TO sb_app;

-- DEFAULT PRIVILEGES su vezane za migracionu rolu; aplikacija dobija DML
-- eksplicitno po tabeli u db/migrate.ts i nema UPDATE/DELETE nad audit_logs.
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
