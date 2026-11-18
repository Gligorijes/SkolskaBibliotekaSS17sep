-- Inicijalizacija baze u Docker kontejneru (izvršava se samo pri prvom pokretanju).
-- aplikacioni korisnik: DML nad tabelama, bez prava izmene audit_logs.
-- migracioni korisnik: DDL (koristi se samo za migracije i seed).

CREATE ROLE sb_migrate LOGIN PASSWORD 'promeni_me_migracije';
CREATE ROLE sb_app LOGIN PASSWORD 'promeni_me_app';

GRANT CONNECT ON DATABASE biblioteka TO sb_migrate, sb_app;
GRANT USAGE ON SCHEMA public TO sb_migrate, sb_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sb_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO sb_app;

-- Audit log je neizmenjiv za aplikacionog korisnika (tabela nastaje migracijom).
DO $$
BEGIN
  IF to_regclass('public.audit_logs') IS NOT NULL THEN
    REVOKE UPDATE, DELETE ON public.audit_logs FROM sb_app;
  END IF;
END $$;
