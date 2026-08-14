ALTER TABLE `sprite` ADD `license` text;--> statement-breakpoint
-- Hand-written, after the generated statement above: every sprite already out
-- there was published under the same terms this column now records, and a
-- gallery half of whose drawings say nothing about their licence is worse than
-- one that says nothing at all. Drafts are left null — they have been released
-- to nobody, and the column means exactly that.
UPDATE `sprite` SET `license` = 'CC0-1.0' WHERE `status` = 'published';
