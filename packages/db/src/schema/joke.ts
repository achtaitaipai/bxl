import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';
// The vocabulary is contract, not storage: it lives in @repo/contract so the
// browser can read it too, and the column is generated from it here.
import { JOKE_CATEGORIES } from '@repo/contract/joke';
import { user } from '#schema/auth';

/**
 * How this schema stores a point in time.
 *
 * `timestamp_ms` rather than `timestamp`, whose unit is the second: the feed is
 * ordered by `(like_count, created_at, id)` and paginated with a keyset built
 * from those same values, so two jokes written in the same second have to stay
 * distinguishable — a coarser column merges them and the cursor then matches
 * neither `<` nor `=` against its own row.
 *
 * The stored integer is an epoch, which is an instant rather than a wall clock:
 * there is no zone for a machine to read it in, and so no zone for two machines
 * to disagree on.
 */
const FEED_TIMESTAMP = { mode: 'timestamp_ms' } as const;

// `unixepoch()` on its own is whole seconds, which would put every row written
// in the same second at the same point in the feed. The same expression Better
// Auth generates into `schema/auth.ts`, so the two agree.
const NOW_MS = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

// SQLite has no enum type, so the vocabulary is enforced by a constraint rather
// than by the column. `text({ enum })` alone only narrows the TypeScript type —
// the database would take any string.
//
// `sql.raw` rather than an interpolation, which drizzle would turn into a bound
// parameter: a CHECK is compiled once into the table definition, and a `?` there
// is a constraint that can never be true. The values are a literal tuple from
// `@repo/contract`, so there is nothing to bind against anyway.
const categoryCheck = check(
  'joke_category_check',
  sql.raw(
    `"category" in (${JOKE_CATEGORIES.map((category) => `'${category}'`).join(', ')})`,
  ),
);

export const joke = sqliteTable(
  'joke',
  {
    id: text('id')
      .primaryKey()
      // No `gen_random_uuid()` to call here, so the id is minted by whoever
      // inserts the row. Still a uuid: `@repo/contract` validates it as one on
      // the way in, and the keyset cursor carries it back out.
      .$defaultFn(() => crypto.randomUUID()),
    title: text('title').notNull(),
    content: text('content').notNull(),
    category: text('category', { enum: JOKE_CATEGORIES }).notNull(),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // Denormalised on purpose: the feed is ordered by it and paginated with a
    // keyset, and neither works on a `count(*)` computed per page. `jokeLike`
    // stays the source of truth — every write moves both, in one transaction.
    likeCount: integer('like_count').notNull().default(0),
    createdAt: integer('created_at', FEED_TIMESTAMP).default(NOW_MS).notNull(),
    updatedAt: integer('updated_at', FEED_TIMESTAMP)
      .default(NOW_MS)
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index('joke_author_id_idx').on(table.authorId),
    // Keyset pagination reads the feed in this exact order, so the index has to
    // match it column for column. No `desc` on any of them: the feed orders all
    // three the same way, and SQLite walks an ascending index backwards for
    // that. Only a mixed ordering would need the directions spelled out.
    index('joke_like_count_created_at_id_idx').on(
      table.likeCount,
      table.createdAt,
      table.id,
    ),
    index('joke_category_idx').on(table.category),
    categoryCheck,
  ],
);

/**
 * One row per (joke, reader). The composite primary key is the whole rule: a
 * reader cannot like twice, and the database says so rather than the service.
 */
export const jokeLike = sqliteTable(
  'joke_like',
  {
    jokeId: text('joke_id')
      .notNull()
      .references(() => joke.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', FEED_TIMESTAMP).default(NOW_MS).notNull(),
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
