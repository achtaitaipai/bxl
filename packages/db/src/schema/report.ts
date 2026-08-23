import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import { user } from '#schema/auth';
import { sprite } from '#schema/sprite';

// The same unit and the same expression as `schema/sprite.ts`, for the reason
// it gives there: an epoch in milliseconds, read the same way by every machine.
const REPORT_TIMESTAMP = { mode: 'timestamp_ms' } as const;
const NOW_MS = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * « Somebody thinks a moderator should look at this », one row per person who
 * said so.
 *
 * **One table with two nullable foreign keys, rather than a `target_type` and a
 * `target_id`.** A polymorphic id cannot carry a foreign key, and the cascade is
 * the mechanism this schema runs on rather than decoration: a deleted sprite
 * takes its likes, its notifications and its forks with it. A report about a
 * drawing that no longer exists would otherwise outlive its target, keep
 * counting, and list rows pointing at nothing — with nowhere the drift could be
 * noticed.
 *
 * And one table rather than two — `sprite_report` and `user_report` — because
 * two would not remove the polymorphism, they would move it: `notification`
 * would then need one nullable foreign key *per table* to say which report a
 * line is about, and every count, list and insert path would double.
 *
 * The two unique indexes are the deduplication: an account reports a target
 * once, and the count below therefore means « how many distinct people flagged
 * this » — a number a moderator can act on, rather than one a single reader can
 * inflate by clicking twice. Each constrains only the rows whose column is
 * filled: SQLite holds NULLs distinct in a unique index, which is the same trick
 * `notification_fork_unique` leans on, so every sprite report sits outside the
 * account one and the other way round. No partial predicate needed.
 */
export const report = sqliteTable(
  'report',
  {
    // A uuid, like every id in this schema but `notification.id` — nothing
    // paginates a stream of these, so there is no reason for the integer that
    // one is obliged to be.
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    reporterId: text('reporter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),

    // Exactly one of the next two is set, and the CHECK below is what says so.
    spriteId: text('sprite_id').references(() => sprite.id, {
      onDelete: 'cascade',
    }),

    targetUserId: text('target_user_id').references(() => user.id, {
      onDelete: 'cascade',
    }),

    // What is actually wrong, in the reporter's own words. The whole point of
    // the feature: a count says something was flagged, this says what to look
    // at. Never rendered anywhere but the moderator's list — see
    // `features/report/service.ts` for why it does not travel in the bell.
    message: text('message').notNull(),

    createdAt: integer('created_at', REPORT_TIMESTAMP)
      .default(NOW_MS)
      .notNull(),
  },
  (table) => [
    // « One report per person per target », said by the database rather than by
    // the service — so a retried request and a second tab collide here instead
    // of writing a second row.
    uniqueIndex('report_sprite_reporter_unique').on(
      table.spriteId,
      table.reporterId,
    ),
    uniqueIndex('report_user_reporter_unique').on(
      table.targetUserId,
      table.reporterId,
    ),

    // The ordering key of each list, and its pagination key: newest first, with
    // the id closing the tie — two people can report within the same
    // millisecond, and a key that ties lets a page cut through the middle of one
    // and lose a row. The same shape as
    // `sprite_like_sprite_id_created_at_user_id_idx`, for the same reason.
    index('report_sprite_id_created_at_id_idx').on(
      table.spriteId,
      table.createdAt,
      table.id,
    ),
    index('report_target_user_id_created_at_id_idx').on(
      table.targetUserId,
      table.createdAt,
      table.id,
    ),

    // What the hourly ceiling counts, and what the guest-upgrade pass in
    // `@repo/auth` reads to move a reporter's rows onto their new account.
    index('report_reporter_id_created_at_idx').on(
      table.reporterId,
      table.createdAt,
    ),

    // Exactly one target, arithmetically: SQLite has no xor, and `is null`
    // yields 1 or 0, so the two summing to 1 is « one of them is null and the
    // other is not ». Neither both, which would make the count ambiguous, nor
    // neither, which would be a report about nothing.
    //
    // `sql.raw` for the reason `schema/sprite.ts` gives: an interpolation
    // becomes a bound parameter, and a `?` compiled into a table definition is
    // a constraint that can never be true.
    check(
      'report_target_check',
      sql.raw(`(("sprite_id" is null) + ("target_user_id" is null)) = 1`),
    ),
  ],
);

export type Report = typeof report.$inferSelect;
