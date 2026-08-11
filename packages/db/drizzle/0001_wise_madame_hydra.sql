CREATE TYPE "public"."joke_category" AS ENUM('dad-joke', 'carambar', 'humour-noir', 'jeu-de-mots', 'absurde', 'autre');--> statement-breakpoint
CREATE TABLE "joke" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"category" "joke_category" NOT NULL,
	"author_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "joke" ADD CONSTRAINT "joke_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "joke_author_id_idx" ON "joke" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "joke_created_at_id_idx" ON "joke" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "joke_category_idx" ON "joke" USING btree ("category");