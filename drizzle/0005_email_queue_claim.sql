-- Red mejlova: atomarno preuzimanje redova od strane cron workera.
-- Bez locked_at bi dva istovremena cron poziva mogla da pošalju isti mejl dvaput.
ALTER TABLE "email_queue" ADD COLUMN IF NOT EXISTS "locked_at" timestamptz;

CREATE INDEX IF NOT EXISTS "email_queue_claim_idx"
ON "email_queue" ("sent_at", "locked_at", "created_at");
