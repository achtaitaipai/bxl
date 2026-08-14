CREATE TABLE `user_link` (
	`user_id` text NOT NULL,
	`position` integer NOT NULL,
	`url` text NOT NULL,
	PRIMARY KEY(`user_id`, `position`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `user_profile` (
	`user_id` text PRIMARY KEY NOT NULL,
	`handle` text NOT NULL,
	`bio` text DEFAULT '' NOT NULL,
	`avatar_sprite_id` text,
	`avatar_seed` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`avatar_sprite_id`) REFERENCES `sprite`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_profile_handle_unique` ON `user_profile` (`handle`);--> statement-breakpoint
CREATE INDEX `user_profile_avatar_sprite_id_idx` ON `user_profile` (`avatar_sprite_id`);--> statement-breakpoint
--
-- Hand-written, below what drizzle-kit generated: every account needs a profile
-- row, and the hook in `@repo/auth` only mints one for accounts opened after
-- this migration. Without the backfill, a database with rows in it comes out the
-- other side with users no `/u/<handle>` reaches — including the seeded ones.
--
-- The handle is a serial number rather than the name folded, because the folding
-- is `@repo/contract/slug` and SQLite has no way to strip an accent. `user-1`,
-- `user-2` reads as a placeholder, which is what it is: the owner renames it in
-- the profile dialog, and nothing has linked to it yet. Unique by construction —
-- the count of rows at or before this one, over a table nobody is writing to
-- while a migration runs.
--
-- Spelled out rather than `u1`: `handleInput` refuses anything under
-- `HANDLE_MIN_LENGTH` (3), so a two-character handle is an address its owner
-- cannot open — and the dialog that would let them rename themselves out of it
-- lives on that very page.
--
-- `random()` is SQLite's, and signed: `abs` folds it, `% 2147483646` bounds it to
-- `AVATAR_SEED_MAX`, and the `+ 1` lifts it off zero, which `avatarSeedInput`
-- refuses. abs(-9223372036854775808) is the one input that stays negative, and
-- the modulo runs first.
--
INSERT INTO `user_profile` (`user_id`, `handle`, `avatar_seed`)
SELECT
  `u`.`id`,
  'user-' || (SELECT count(*) FROM `user` AS `earlier` WHERE `earlier`.`rowid` <= `u`.`rowid`),
  abs(random() % 2147483646) + 1
FROM `user` AS `u`;