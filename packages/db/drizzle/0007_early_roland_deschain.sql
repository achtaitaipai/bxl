ALTER TABLE `sprite` ADD `forked_from_id` text REFERENCES sprite(id) ON DELETE set null;--> statement-breakpoint
CREATE INDEX `sprite_forked_from_id_idx` ON `sprite` (`forked_from_id`);