DROP INDEX `sprite_pixels_unique`;--> statement-breakpoint
ALTER TABLE `sprite` ADD `status` text DEFAULT 'published' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `sprite_pixels_unique` ON `sprite` (`pixels`) WHERE "status" = 'published';