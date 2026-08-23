PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_sprite` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`slug` text NOT NULL,
	`pixels` text NOT NULL,
	`color_key` integer GENERATED ALWAYS AS (((max(((length("pixels") - length(replace("pixels", '4', ''))) * 16 + 9), ((length("pixels") - length(replace("pixels", '9', ''))) * 16 + 8), ((length("pixels") - length(replace("pixels", '6', ''))) * 16 + 7), ((length("pixels") - length(replace("pixels", '5', ''))) * 16 + 6), ((length("pixels") - length(replace("pixels", '7', ''))) * 16 + 5), ((length("pixels") - length(replace("pixels", '3', ''))) * 16 + 4), ((length("pixels") - length(replace("pixels", '8', ''))) * 16 + 3), ((length("pixels") - length(replace("pixels", '1', ''))) * 16 + 2), ((length("pixels") - length(replace("pixels", '2', ''))) * 16 + 1), ((length("pixels") - length(replace("pixels", '0', ''))) * 16 + 0))) % 16)) VIRTUAL NOT NULL,
	`category` text NOT NULL,
	`status` text DEFAULT 'published' NOT NULL,
	`license` text,
	`forked_from_id` text,
	`author_id` text,
	`like_count` integer DEFAULT 0 NOT NULL,
	`banned_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`forked_from_id`) REFERENCES `sprite`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`author_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "sprite_category_check" CHECK("category" in ('travel-places', 'people', 'food-drink', 'animals-nature', 'objects', 'symbols', 'tiles', 'abstract'))
);
--> statement-breakpoint
-- HAND-CORRECTED, the same correction `0005` needed and for the same reason:
-- `color_key` is a VIRTUAL generated column and SQLite refuses an INSERT that
-- names one, while drizzle-kit lists every column of the rebuilt table. Left
-- out on both sides — it is recomputed from `pixels` on the way out, so there
-- is nothing to carry over.
--
-- The rebuild itself is what `author_id` costs: SQLite has no way to drop a
-- NOT NULL in place. Every row already there keeps the author it had, and the
-- column is only *allowed* to be null from here on — which is the state the
-- drawings inherited from the previous version of this site arrived in.
INSERT INTO `__new_sprite`("id", "title", "slug", "pixels", "category", "status", "license", "forked_from_id", "author_id", "like_count", "banned_at", "created_at", "updated_at") SELECT "id", "title", "slug", "pixels", "category", "status", "license", "forked_from_id", "author_id", "like_count", "banned_at", "created_at", "updated_at" FROM `sprite`;--> statement-breakpoint
DROP TABLE `sprite`;--> statement-breakpoint
ALTER TABLE `__new_sprite` RENAME TO `sprite`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `sprite_author_id_idx` ON `sprite` (`author_id`);--> statement-breakpoint
CREATE INDEX `sprite_like_count_created_at_id_idx` ON `sprite` (`like_count`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `sprite_created_at_id_idx` ON `sprite` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `sprite_color_key_created_at_id_idx` ON `sprite` (`color_key`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `sprite_category_idx` ON `sprite` (`category`);--> statement-breakpoint
CREATE INDEX `sprite_forked_from_id_idx` ON `sprite` (`forked_from_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `sprite_slug_unique` ON `sprite` (`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `sprite_pixels_unique` ON `sprite` (`pixels`) WHERE "status" = 'published';