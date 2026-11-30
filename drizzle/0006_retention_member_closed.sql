-- Retencija rezervacija: terminalni datum, ne datum kreiranja.
ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "closed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "reservations_closed_at_idx" ON "reservations" USING btree ("closed_at");--> statement-breakpoint
UPDATE "reservations"
SET "closed_at" = greatest(fulfilled_at, cancelled_at, expires_at)
WHERE closed_at IS NULL
  AND status IN ('fulfilled', 'expired', 'cancelled')
  AND (fulfilled_at IS NOT NULL OR cancelled_at IS NOT NULL OR expires_at IS NOT NULL);--> statement-breakpoint
-- Brzi pruning isteklih batch-eva i snapshot-a.
CREATE INDEX IF NOT EXISTS "import_batches_expires_idx" ON "import_batches" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "operation_snapshots_expires_idx" ON "operation_snapshots" USING btree ("expires_at");--> statement-breakpoint
-- Kanonizacija članskih brojeva: prvo velika slova, pa uklanjanje QR prefiksa.
-- Ako dva različita korisnika posle kanonizacije dobiju isti broj, migracija
-- namerno puca – nikad se ne briše ni jedan identitet automatski.
DO $$
DECLARE
  collision text;
BEGIN
  SELECT normalized INTO collision
  FROM (
    SELECT regexp_replace(upper(btrim(member_number)), '^SB17SEP:', '') AS normalized
    FROM users
    WHERE member_number IS NOT NULL
    GROUP BY 1
    HAVING count(DISTINCT id) > 1
  ) AS duplicates
  LIMIT 1;
  IF collision IS NOT NULL THEN
    RAISE EXCEPTION 'Kanonizacija članskih brojeva: duplikat %; odbijam migraciju', collision;
  END IF;
END $$;--> statement-breakpoint
UPDATE users
SET member_number = regexp_replace(upper(btrim(member_number)), '^SB17SEP:', '')
WHERE member_number IS NOT NULL
  AND member_number <> regexp_replace(upper(btrim(member_number)), '^SB17SEP:', '');--> statement-breakpoint
-- Funkcionalni jedinstveni indeks iz 0004 se ponovo gradi nad kanonskim vrednostima.
DROP INDEX IF EXISTS public.users_member_number_upper_idx;--> statement-breakpoint
CREATE UNIQUE INDEX users_member_number_upper_idx ON users (upper(member_number)) WHERE member_number IS NOT NULL;
