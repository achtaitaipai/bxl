-- Hand-edited after generation: drizzle-kit emits a bare `SET DATA TYPE`, which
-- reinterprets the existing values in the session's TimeZone. The rows were
-- written as UTC by node-postgres, so `AT TIME ZONE 'UTC'` is what keeps them
-- where they are on a server that is not on UTC.
ALTER TABLE "joke" ALTER COLUMN "created_at" SET DATA TYPE timestamp (3) with time zone USING "created_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "joke" ALTER COLUMN "created_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "joke" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone USING "updated_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "joke" ALTER COLUMN "updated_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "joke_like" ALTER COLUMN "created_at" SET DATA TYPE timestamp (3) with time zone USING "created_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "joke_like" ALTER COLUMN "created_at" SET DEFAULT now();
