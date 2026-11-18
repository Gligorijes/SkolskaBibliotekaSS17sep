-- Lokalno okruženje (PostgreSQL 17). Pokrenuti kao superuser:
--   psql -U postgres -f scripts/postgres-local-setup.sql
-- Lozinke su samo za razvoj – u produkciji obavezno zameniti.

CREATE DATABASE biblioteka_dev;

CREATE ROLE sb_migrate LOGIN PASSWORD 'promeni_me_migracije';
CREATE ROLE sb_app LOGIN PASSWORD 'promeni_me_app';
GRANT ALL PRIVILEGES ON DATABASE biblioteka_dev TO sb_migrate;
GRANT CONNECT ON DATABASE biblioteka_dev TO sb_app;

\connect biblioteka_dev

GRANT USAGE, CREATE ON SCHEMA public TO sb_migrate;
GRANT USAGE ON SCHEMA public TO sb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE sb_migrate IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE sb_migrate IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO sb_app;
