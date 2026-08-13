import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
// The vocabulary is contract, not storage: it lives in @repo/contract so the
// browser can read it too, and the column is generated from it here.
import { SPRITE_CATEGORIES } from '@repo/contract/sprite';
import { user } from '#schema/auth';

/**
 * How this schema stores a point in time.
 *
 * `timestamp_ms` rather than `timestamp`, whose unit is the second: the feed is
 * ordered by `(like_count, created_at, id)` and paginated with a keyset built
 * from those same values, so two sprites written in the same second have to stay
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
  'sprite_category_check',
  sql.raw(
    `"category" in (${SPRITE_CATEGORIES.map((category) => `'${category}'`).join(', ')})`,
  ),
);

export const sprite = sqliteTable(
  'sprite',
  {
    id: text('id')
      .primaryKey()
      // No `gen_random_uuid()` to call here, so the id is minted by whoever
      // inserts the row. Still a uuid: `@repo/contract` validates it as one on
      // the way in, and the keyset cursor carries it back out.
      .$defaultFn(() => crypto.randomUUID()),
    title: text('title').notNull(),
    // Derived from the title when the row is created, then never moved: a slug
    // is an address, and re-deriving it on a retitle would break every link
    // already shared. `@repo/api` owns the derivation and the suffixing.
    slug: text('slug').notNull(),
    // The drawing: 64 characters, one per pixel, read row by row. Deliberately
    // no CHECK — expressing "64 characters from an eleven-symbol alphabet" in
    // SQLite takes a `glob` pattern no reader would thank us for, and the zod
    // schema in `@repo/contract` is where that rule is legible. Unique, though:
    // see `sprite_pixels_unique` below.
    pixels: text('pixels').notNull(),
    category: text('category', { enum: SPRITE_CATEGORIES }).notNull(),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // Denormalised on purpose: the feed is ordered by it and paginated with a
    // keyset, and neither works on a `count(*)` computed per page. `spriteLike`
    // stays the source of truth — every write moves both, in one transaction.
    likeCount: integer('like_count').notNull().default(0),
    createdAt: integer('created_at', FEED_TIMESTAMP).default(NOW_MS).notNull(),
    updatedAt: integer('updated_at', FEED_TIMESTAMP)
      .default(NOW_MS)
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index('sprite_author_id_idx').on(table.authorId),
    // Keyset pagination reads the feed in this exact order, so the index has to
    // match it column for column. No `desc` on any of them: the feed orders all
    // three the same way, and SQLite walks an ascending index backwards for
    // that. Only a mixed ordering would need the directions spelled out.
    index('sprite_like_count_created_at_id_idx').on(
      table.likeCount,
      table.createdAt,
      table.id,
    ),
    // The same thing for « les plus récents », whose keyset drops the like count
    // and so cannot walk the index above: its leading column is the one that
    // sort ignores. « Au hasard » has no index and cannot have one — its order
    // is an expression over a seed the request brings with it, so neither the
    // ORDER BY nor the keyset's WHERE can be walked, and every one of its pages
    // scans and sorts the table whole. The one sort whose cost grows with the
    // feed rather than with the page.
    index('sprite_created_at_id_idx').on(table.createdAt, table.id),
    index('sprite_category_idx').on(table.category),
    // The service picks a free slug before inserting, so this fires only on a
    // race between two writers. It is still what makes "unique" true rather
    // than merely intended — and what a reader of the schema learns it from.
    uniqueIndex('sprite_slug_unique').on(table.slug),
    // One drawing, one sprite — across the whole table, not per author: the
    // point is a gallery where no two tiles look alike, and « quelqu'un l'a
    // déjà dessiné » is the answer either way.
    //
    // The column holds the drawing verbatim and its alphabet has no case, so
    // equality on the text *is* equality on the image: two rows collide exactly
    // when they would render the same 8×8. The service looks the drawing up
    // before writing, for the same reason `claimSlug` does — this index is the
    // backstop for a race, and what makes the rule true rather than intended.
    uniqueIndex('sprite_pixels_unique').on(table.pixels),
    categoryCheck,
  ],
);

/**
 * One row per (sprite, reader). The composite primary key is the whole rule: a
 * reader cannot like twice, and the database says so rather than the service.
 */
export const spriteLike = sqliteTable(
  'sprite_like',
  {
    spriteId: text('sprite_id')
      .notNull()
      .references(() => sprite.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', FEED_TIMESTAMP).default(NOW_MS).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.spriteId, table.userId] }),
    // The primary key already covers the (sprite, reader) lookup; this one is
    // for the other direction, which is what the `on delete cascade` walks.
    index('sprite_like_user_id_idx').on(table.userId),
  ],
);

export type Sprite = typeof sprite.$inferSelect;
export type SpriteLike = typeof spriteLike.$inferSelect;
