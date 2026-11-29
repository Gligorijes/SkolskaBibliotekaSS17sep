-- Inicijalizacija baze (Docker prvi start i CI servis). Lozinke su samo za CI/test;
-- produkcija koristi env-driven scripts/postgres-init.sh.
-- aplikacioni korisnik: DML nad tabelama, bez prava izmene audit_logs.
-- migracioni korisnik: DDL (koristi se samo za migracije i seed).

CREATE ROLE sb_migrate LOGIN PASSWORD 'promeni_me_migracije';
CREATE ROLE sb_app LOGIN PASSWORD 'promeni_me_app';

GRANT CONNECT ON DATABASE biblioteka TO sb_migrate, sb_app;
-- Drizzle migrator kreira šemu `drizzle` za evidenciju migracija, a pg_trgm je
-- trusted ekstenzija – za oboje je potrebno CREATE pravo na nivou baze.
GRANT CREATE ON DATABASE biblioteka TO sb_migrate;
GRANT USAGE ON SCHEMA public TO sb_app;
GRANT USAGE, CREATE ON SCHEMA public TO sb_migrate;
-- DEFAULT PRIVILEGES važe za rolu koja ih postavlja; eksplicitno za sb_migrate.
ALTER DEFAULT PRIVILEGES FOR ROLE sb_migrate IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE sb_migrate IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO sb_app;

-- Audit log je neizmenjiv za aplikacionog korisnika (tabela nastaje migracijom).
DO $$
BEGIN
  IF to_regclass('public.audit_logs') IS NOT NULL THEN
    REVOKE UPDATE, DELETE ON public.audit_logs FROM sb_app;
  END IF;
END $$;
