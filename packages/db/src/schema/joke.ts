import {
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
// The vocabulary is contract, not storage: it lives in @repo/contract so the
// browser can read it too, and the column is generated from it here.
import { JOKE_CATEGORIES } from '@repo/contract/joke';
import { user } from '#schema/auth';

export const jokeCategory = pgEnum('joke_category', JOKE_CATEGORIES);

/**
 * How this schema stores a point in time.
 *
 * `precision: 3` because a JS `Date` holds milliseconds and Postgres defaults
 * to microseconds: a row written as `10:00:00.123456` comes back as a `Date` of
 * `.123`, and the keyset cursor built from it then matches neither `<` nor `=`
 * against its own row — the feed silently skips whatever shares its like count.
 * Storing what the application can represent is what keeps the two in step.
 *
 * `withTimezone` because node-postgres parses a bare `timestamp` in the
 * process's local zone, so the same row would deserialise differently on a
 * machine that is not on UTC.
 */
const FEED_TIMESTAMP = { precision: 3, withTimezone: true } as const;

export const joke = pgTable(
  'joke',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    title: text('title').notNull(),
    content: text('content').notNull(),
    category: jokeCategory('category').notNull(),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // Denormalised on purpose: the feed is ordered by it and paginated with a
    // keyset, and neither works on a `count(*)` computed per page. `jokeLike`
    // stays the source of truth — every write moves both, in one transaction.
    likeCount: integer('like_count').notNull().default(0),
    // Millisecond precision, with a zone, and both matter — see the note above
    // `FEED_TIMESTAMP` below.
    createdAt: timestamp('created_at', FEED_TIMESTAMP).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', FEED_TIMESTAMP)
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index('joke_author_id_idx').on(table.authorId),
    // Keyset pagination reads the feed in this exact order, so the index has to
    // match it column for column — including the directions.
    index('joke_like_count_created_at_id_idx').on(
      table.likeCount.desc(),
      table.createdAt.desc(),
      table.id.desc(),
    ),
    index('joke_category_idx').on(table.category),
  ],
);

/**
 * One row per (joke, reader). The composite primary key is the whole rule: a
 * reader cannot like twice, and the database says so rather than the service.
 */
export const jokeLike = pgTable(
  'joke_like',
  {
    jokeId: uuid('joke_id')
      .notNull()
      .references(() => joke.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', FEED_TIMESTAMP).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.jokeId, table.userId] }),
    // The primary key already covers the (joke, reader) lookup; this one is for
    // the other direction, which is what the `on delete cascade` walks.
    index('joke_like_user_id_idx').on(table.userId),
  ],
);

export type Joke = typeof joke.$inferSelect;
export type JokeLike = typeof jokeLike.$inferSelect;
