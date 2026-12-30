CREATE TABLE `sprite_embedding` (
	`sprite_id` text PRIMARY KEY NOT NULL,
	`vector` blob NOT NULL,
	`bias` real NOT NULL,
	`title` text NOT NULL,
	`model` text NOT NULL,
	`embedded_at` integer NOT NULL,
	FOREIGN KEY (`sprite_id`) REFERENCES `sprite`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sprite_embedding_embedded_at_idx` ON `sprite_embedding` (`embedded_at`);