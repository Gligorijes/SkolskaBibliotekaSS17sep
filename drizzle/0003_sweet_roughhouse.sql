CREATE TYPE "public"."account_status" AS ENUM('active', 'graduate', 'archived', 'anonymized', 'withdrawn');--> statement-breakpoint
ALTER TABLE "reservations" ADD COLUMN "copy_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "last_totp_step" bigint;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "account_status" "account_status" DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "graduated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "withdrawn_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "transition_excluded" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_copy_id_book_copies_id_fk" FOREIGN KEY ("copy_id") REFERENCES "public"."book_copies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "loans_active_copy_uniq" ON "loans" USING btree ("copy_id") WHERE "loans"."returned_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "reservations_active_user_book_uniq" ON "reservations" USING btree ("user_id","book_id") WHERE "reservations"."status" in ('waiting', 'ready');--> statement-breakpoint
CREATE UNIQUE INDEX "reservations_held_copy_uniq" ON "reservations" USING btree ("copy_id") WHERE "reservations"."status" = 'ready';--> statement-breakpoint
CREATE UNIQUE INDEX "school_years_active_idx" ON "school_years" USING btree ("is_active") WHERE "school_years"."is_active" = true;--> statement-breakpoint
-- Full-text pretraga kataloga (brza, uz trigram fallback iz 0000 migracije).
CREATE INDEX IF NOT EXISTS "books_search_fts_idx" ON "books" USING gin (to_tsvector('simple', coalesce("search_text", '')));