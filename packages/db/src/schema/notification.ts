import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import {
  NOTIFICATION_LIKE,
  NOTIFICATION_REPORT,
  NOTIFICATION_TYPES,
} from '@repo/contract/notification';
import { user } from '#schema/auth';
import { report } from '#schema/report';
import { sprite } from '#schema/sprite';

// The same unit and the same expression as `schema/sprite.ts`, for the reason it
// gives there: an epoch in milliseconds, read the same way by every machine.
const NOTIFICATION_TIMESTAMP = { mode: 'timestamp_ms' } as const;
const NOW_MS = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

// The vocabulary is contract rather than storage, and the CHECK is built from
// the same tuple the TypeScript type is — `sql.raw` for the reason
// `schema/sprite.ts` gives: an interpolation becomes a bound parameter, and a
// `?` compiled into a table definition is a constraint that can never be true.
const typeCheck = check(
  'notification_type_check',
  sql.raw(
    `"type" in (${NOTIFICATION_TYPES.map((type) => `'${type}'`).join(', ')})`,
  ),
);

/**
 * What one reader is told, one row per event.
 *
 * It was « what an author is told about their own sprites » until reports
 * arrived, and the difference is worth stating: a report is addressed to every
 * moderator rather than to an owner, and the thing it is about may be an account
 * rather than a drawing. So `sprite_id` is nullable now, and a report line
 * reaches what it is about through `report_id` instead.
 *
 * Two states rather than one flag, and they answer different questions. A
 * notification is *opened* when the panel that listed it was opened, which is
 * what the count on the bell reads; it is *read* when the reader clicked that
 * particular line. Opening the panel therefore drops the badge to zero without
 * claiming anything about what was actually looked at, and the lines that were
 * not stay marked as such.
 */
export const notification = sqliteTable(
  'notification',
  {
    /**
     * An auto-incremented integer, where every other id in this schema is a
     * uuid — because this one is also the cursor of the live stream.
     *
     * On reconnect the browser sends back the last id it received, and the
     * server answers with what came after it. A v4 uuid cannot be asked that
     * question, and `created_at` cannot either: two notifications written in the
     * same millisecond would have the comparison either skip one or repeat it.
     *
     * `autoIncrement` explicitly, which is not cosmetic. Without the keyword
     * SQLite reuses the rowid of the highest row once it is deleted — and these
     * rows *are* deleted, in cascade with the sprite they are about. A new
     * notification born under an id already served would never reach the one
     * reader holding a cursor past it, silently.
     */
    id: integer('id').primaryKey({ autoIncrement: true }),

    // Who is being told: the author of the sprite that was acted on. Denormalised
    // from `sprite.author_id` rather than joined for, because it is the column
    // the feed and the badge are both indexed by.
    recipientId: text('recipient_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),

    // Who acted. Never the recipient: the service declines to write the row
    // rather than the reads learning to filter it out, so « I liked my own
    // sprite » costs nothing anywhere downstream.
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),

    type: text('type', { enum: NOTIFICATION_TYPES }).notNull(),

    // The recipient's own sprite — the one that was liked, or the one that was
    // drawn from. Holding the same thing for both types is what lets one
    // sentence be built from the same columns either way.
    //
    // Null on a report, and deliberately so even when the report is *about* a
    // sprite. The join this column feeds carries the ban rule, so a line naming
    // a banned drawing drops out whole — right for a like, and exactly wrong for
    // a report, which would then vanish from a moderator's bell at the moment
    // they acted on it. A report reaches its subject through `report_id`, whose
    // joins filter nothing.
    spriteId: text('sprite_id').references(() => sprite.id, {
      onDelete: 'cascade',
    }),

    // The sprite that came out of the fork, and null for a like. It is where the
    // click leads: what a fork is worth looking at is the drawing it became.
    forkId: text('fork_id').references(() => sprite.id, {
      onDelete: 'cascade',
    }),

    /**
     * The report this line announces, and null for everything else.
     *
     * A foreign key rather than a `target_user_id` beside `sprite_id`, for three
     * things it buys at once. It is the only column that says *which* report the
     * line is about, which is what makes « one notification per moderator per
     * report » expressible at all. It cascades, so a report that goes with its
     * sprite or its account takes every moderator's copy with it. And the
     * idempotency below is one index over it instead of two scoped by type.
     */
    reportId: text('report_id').references(() => report.id, {
      onDelete: 'cascade',
    }),

    openedAt: integer('opened_at', NOTIFICATION_TIMESTAMP),
    readAt: integer('read_at', NOTIFICATION_TIMESTAMP),
    createdAt: integer('created_at', NOTIFICATION_TIMESTAMP)
      .default(NOW_MS)
      .notNull(),
  },
  (table) => [
    // Both the reader's own feed and the stream's replay walk this one. `id`
    // being monotonic, it orders and paginates on its own — there is no
    // composed key here of the sort `sprite` is obliged to carry.
    index('notification_recipient_id_idx').on(table.recipientId, table.id),
    // What the bell counts, and the only read that looks at `opened_at`.
    index('notification_recipient_opened_at_idx').on(
      table.recipientId,
      table.openedAt,
    ),
    // A like clicked twice tells its author once, and unliking erases nothing:
    // the event happened, and a badge that counted down would be a badge that
    // lies about what is left to look at. Said by the index rather than by the
    // service, which is why re-liking a year later is silent too.
    //
    // Partial, and the predicate is a literal for the reason the CHECK above is
    // built with `sql.raw`.
    uniqueIndex('notification_like_unique')
      .on(table.actorId, table.spriteId)
      .where(sql.raw(`"type" = '${NOTIFICATION_LIKE}'`)),
    // A fork tells its parent's author once, however many times the publish that
    // announces it is retried. SQLite admits any number of NULLs in a unique
    // index, so every like sits outside this one rather than colliding in it.
    uniqueIndex('notification_fork_unique').on(table.forkId),
    // One line per moderator per report, however many times the write that
    // fans it out is retried. Null for every like and every fork, so both sit
    // outside this index the way they sit outside the fork's — see the note
    // above on what SQLite does with NULLs here.
    uniqueIndex('notification_report_unique').on(
      table.recipientId,
      table.reportId,
    ),
    typeCheck,
    // « A report line names a report, and nothing else does. » The shape of the
    // row said once, here, rather than trusted to every writer — the column is
    // nullable because three of the four types have no report, not because a
    // report may have none. A literal for the reason the CHECK above is built
    // with `sql.raw`.
    check(
      'notification_report_shape_check',
      sql.raw(
        `("type" = '${NOTIFICATION_REPORT}') = ("report_id" is not null)`,
      ),
    ),
  ],
);

export type Notification = typeof notification.$inferSelect;
