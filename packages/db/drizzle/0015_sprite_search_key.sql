-- The generated statement had no DEFAULT, which SQLite refuses on ADD COLUMN
-- ... NOT NULL whatever the table holds. The empty string is there for this
-- statement alone: the schema declares none, so every insert through drizzle
-- has to name the key, and the UPDATE below leaves no row on it.
ALTER TABLE `sprite` ADD `search_key` text DEFAULT '' NOT NULL;--> statement-breakpoint
-- Hand-written. The key is `fold` over the title, and `fold` — NFD, combining
-- marks stripped, anything outside [a-z0-9] turned into a dash — cannot be
-- spelled in SQL. So the backfill approximates it from the two things a row
-- already holds:
--
-- - the slug, which *is* `fold` over the title as it stood at creation: exact,
--   accents included, for every sprite never renamed;
-- - the title lowered, spaces made dashes, for the ones that were: exact
--   for a plain ASCII title, which is most of them.
--
-- Joined by a space, which `fold` never produces, so no folded query can match
-- across the seam. A sprite renamed before this migration also answers to its
-- old name until it is next edited, or until `node dist/search-keys.mjs`
-- replaces every approximation with the real key — see
-- `apps/server/src/search-keys.ts`, which exists for exactly this.
UPDATE `sprite` SET `search_key` = CASE
  WHEN replace(lower(`title`), ' ', '-') = `slug` THEN `slug`
  ELSE `slug` || ' ' || replace(lower(`title`), ' ', '-')
END;
