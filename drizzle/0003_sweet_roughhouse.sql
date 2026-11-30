-- Idempotentnost: enum, kolone, constraint-i i indeksi se dodaju samo ako ne postoje.
DO $$
BEGIN
  IF to_regtype('public.account_status') IS NULL THEN
    CREATE TYPE "public"."account_status" AS ENUM('active', 'graduate', 'archived', 'anonymized', 'withdrawn');
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "copy_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_totp_step" bigint;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "account_status" "account_status" DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "graduated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "withdrawn_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "transition_excluded" boolean DEFAULT false NOT NULL;--> statement-breakpoint
DO $$
BEGIN
  IF to_regclass('public.reservations') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conname = 'reservations_copy_id_book_copies_id_fk'
         AND conrelid = 'public.reservations'::regclass
     ) THEN
    ALTER TABLE "reservations" ADD CONSTRAINT "reservations_copy_id_book_copies_id_fk" FOREIGN KEY ("copy_id") REFERENCES "public"."book_copies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "loans_active_copy_uniq" ON "loans" USING btree ("copy_id") WHERE "loans"."returned_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "reservations_active_user_book_uniq" ON "reservations" USING btree ("user_id","book_id") WHERE "reservations"."status" in ('waiting', 'ready');--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "reservations_held_copy_uniq" ON "reservations" USING btree ("copy_id") WHERE "reservations"."status" = 'ready';--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "school_years_active_idx" ON "school_years" USING btree ("is_active") WHERE "school_years"."is_active" = true;--> statement-breakpoint
-- Full-text pretraga kataloga (brza, uz trigram fallback iz 0000 migracije).
CREATE INDEX IF NOT EXISTS "books_search_fts_idx" ON "books" USING gin (to_tsvector('simple', coalesce("search_text", '')));
