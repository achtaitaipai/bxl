ALTER TABLE `user` ADD `role` text DEFAULT 'member';--> statement-breakpoint
ALTER TABLE `user` ADD `banned_at` integer;--> statement-breakpoint
ALTER TABLE `sprite` ADD `banned_at` integer;