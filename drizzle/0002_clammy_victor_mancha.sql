-- Idempotentnost: enum, tabela, constraint-i i indeksi se kreiraju samo ako ne postoje.
DO $$
BEGIN
  IF to_regtype('public.profile_request_status') IS NULL THEN
    CREATE TYPE "public"."profile_request_status" AS ENUM('pending', 'approved', 'rejected');
  END IF;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "profile_change_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "profile_request_status" DEFAULT 'pending' NOT NULL,
	"changes" jsonb NOT NULL,
	"note" text,
	"decided_at" timestamp with time zone,
	"decided_by" uuid,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$
BEGIN
  IF to_regclass('public.profile_change_requests') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conname = 'profile_change_requests_user_id_users_id_fk'
         AND conrelid = 'public.profile_change_requests'::regclass
     ) THEN
    ALTER TABLE "profile_change_requests" ADD CONSTRAINT "profile_change_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF to_regclass('public.profile_change_requests') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conname = 'profile_change_requests_decided_by_users_id_fk'
         AND conrelid = 'public.profile_change_requests'::regclass
     ) THEN
    ALTER TABLE "profile_change_requests" ADD CONSTRAINT "profile_change_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "profile_requests_user_idx" ON "profile_change_requests" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "profile_requests_status_idx" ON "profile_change_requests" USING btree ("status");
