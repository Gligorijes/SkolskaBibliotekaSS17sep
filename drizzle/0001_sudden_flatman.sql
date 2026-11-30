-- Idempotentnost: CREATE TABLE IF NOT EXISTS + zaštićeni ADD CONSTRAINT.
CREATE TABLE IF NOT EXISTS "import_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"file_name" varchar(255) NOT NULL,
	"on_conflict" varchar(16) DEFAULT 'skip' NOT NULL,
	"total_rows" integer DEFAULT 0 NOT NULL,
	"inserted_count" integer DEFAULT 0 NOT NULL,
	"updated_count" integer DEFAULT 0 NOT NULL,
	"skipped_count" integer DEFAULT 0 NOT NULL,
	"error_count" integer DEFAULT 0 NOT NULL,
	"mapping" jsonb,
	"snapshot_id" uuid,
	"created_by" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"undone_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$
BEGIN
  IF to_regclass('public.import_batches') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conname = 'import_batches_snapshot_id_operation_snapshots_id_fk'
         AND conrelid = 'public.import_batches'::regclass
     ) THEN
    ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_snapshot_id_operation_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."operation_snapshots"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF to_regclass('public.import_batches') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conname = 'import_batches_created_by_users_id_fk'
         AND conrelid = 'public.import_batches'::regclass
     ) THEN
    ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "import_batches_created_idx" ON "import_batches" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "import_batches_created_by_idx" ON "import_batches" USING btree ("created_by");
