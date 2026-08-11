CREATE TABLE "joke_like" (
	"joke_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "joke_like_joke_id_user_id_pk" PRIMARY KEY("joke_id","user_id")
);
--> statement-breakpoint
DROP INDEX "joke_created_at_id_idx";--> statement-breakpoint
ALTER TABLE "joke" ADD COLUMN "like_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "joke_like" ADD CONSTRAINT "joke_like_joke_id_joke_id_fk" FOREIGN KEY ("joke_id") REFERENCES "public"."joke"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "joke_like" ADD CONSTRAINT "joke_like_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "joke_like_user_id_idx" ON "joke_like" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "joke_like_count_created_at_id_idx" ON "joke" USING btree ("like_count" DESC NULLS LAST,"created_at" DESC NULLS LAST,"id" DESC NULLS LAST);