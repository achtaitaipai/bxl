CREATE TABLE `notification` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`recipient_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`type` text NOT NULL,
	`sprite_id` text NOT NULL,
	`fork_id` text,
	`opened_at` integer,
	`read_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`recipient_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sprite_id`) REFERENCES `sprite`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`fork_id`) REFERENCES `sprite`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "notification_type_check" CHECK("type" in ('like', 'fork'))
);
--> statement-breakpoint
CREATE INDEX `notification_recipient_id_idx` ON `notification` (`recipient_id`,`id`);--> statement-breakpoint
CREATE INDEX `notification_recipient_opened_at_idx` ON `notification` (`recipient_id`,`opened_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `notification_like_unique` ON `notification` (`actor_id`,`sprite_id`) WHERE "type" = 'like';--> statement-breakpoint
CREATE UNIQUE INDEX `notification_fork_unique` ON `notification` (`fork_id`);