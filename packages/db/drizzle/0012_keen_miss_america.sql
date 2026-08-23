CREATE TABLE `report` (
	`id` text PRIMARY KEY NOT NULL,
	`reporter_id` text NOT NULL,
	`sprite_id` text,
	`target_user_id` text,
	`message` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`reporter_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sprite_id`) REFERENCES `sprite`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "report_target_check" CHECK((("sprite_id" is null) + ("target_user_id" is null)) = 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `report_sprite_reporter_unique` ON `report` (`sprite_id`,`reporter_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `report_user_reporter_unique` ON `report` (`target_user_id`,`reporter_id`);--> statement-breakpoint
CREATE INDEX `report_sprite_id_created_at_id_idx` ON `report` (`sprite_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `report_target_user_id_created_at_id_idx` ON `report` (`target_user_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `report_reporter_id_created_at_idx` ON `report` (`reporter_id`,`created_at`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_notification` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`recipient_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`type` text NOT NULL,
	`sprite_id` text,
	`fork_id` text,
	`report_id` text,
	`opened_at` integer,
	`read_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`recipient_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sprite_id`) REFERENCES `sprite`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`fork_id`) REFERENCES `sprite`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`report_id`) REFERENCES `report`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "notification_type_check" CHECK("type" in ('like', 'fork', 'report')),
	CONSTRAINT "notification_report_shape_check" CHECK(("type" = 'report') = ("report_id" is not null))
);
--> statement-breakpoint
-- HAND-CORRECTED, and it does not survive a regeneration: drizzle-kit lists
-- every column of the *new* table on both sides of this INSERT, `report_id`
-- included — a column the old table does not have, so the statement as
-- generated fails with "no such column: report_id". The same class of
-- correction `0005` needed for `color_key`. Every other column is copied
-- across unchanged; `report_id` is null on every row that already exists,
-- which is what `notification_report_shape_check` requires of a row whose
-- type is not 'report'.
INSERT INTO `__new_notification`("id", "recipient_id", "actor_id", "type", "sprite_id", "fork_id", "opened_at", "read_at", "created_at") SELECT "id", "recipient_id", "actor_id", "type", "sprite_id", "fork_id", "opened_at", "read_at", "created_at" FROM `notification`;--> statement-breakpoint
DROP TABLE `notification`;--> statement-breakpoint
ALTER TABLE `__new_notification` RENAME TO `notification`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `notification_recipient_id_idx` ON `notification` (`recipient_id`,`id`);--> statement-breakpoint
CREATE INDEX `notification_recipient_opened_at_idx` ON `notification` (`recipient_id`,`opened_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `notification_like_unique` ON `notification` (`actor_id`,`sprite_id`) WHERE "type" = 'like';--> statement-breakpoint
CREATE UNIQUE INDEX `notification_fork_unique` ON `notification` (`fork_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `notification_report_unique` ON `notification` (`recipient_id`,`report_id`);