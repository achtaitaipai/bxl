import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  blob,
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
// The vocabulary is contract, not storage: it lives in @repo/contract so the
// browser can read it too, and the column is generated from it here. The
// spectrum is there for the second half of that reason alone — nothing in the
// browser reads it, but the sort it defines is contract, and this file is the
// one that turns it into SQL.
import {
  SPRITE_CATEGORIES,
  SPRITE_COLOR_SPECTRUM,
  SPRITE_PUBLISHED,
  SPRITE_STATUSES,
} from '@repo/contract/sprite';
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

/**
 * Wide enough to hold a spectrum rank, and a power of two so the packing below
 * is a shift in all but spelling. Ten colours need four bits; the assertion is
 * that the tuple never outgrows them, which one digit per colour already caps.
 */
const COLOR_RANK_RADIX = 16;

/**
 * « By colour », as an expression over the drawing.
 *
 * The colour a sprite is mostly made of, ranked along `SPRITE_COLOR_SPECTRUM` —
 * and the whole sort, since the key is what the feed orders by. Counting a
 * character takes `length(x) - length(replace(x, c, ''))`, SQLite having no
 * function for it, so this is ten counts folded into one `max()`.
 *
 * They fold because each is packed with the rank it stands for:
 * `count * 16 + weight`, the weight being the position from the *end* of the
 * spectrum. The largest wins on the count, and ties go to the colour the
 * spectrum reaches first — its weight being the higher. `% 16` reads that
 * weight back out, and it is the key itself: the feed orders every sort DESC,
 * so a key counted from the end walks the spectrum forwards.
 *
 * A drawing with no painted pixel at all ranks as the *first* colour of the
 * spectrum: every count being zero, the largest packed value is the largest
 * weight alone, and it lands among the reds at the head of the feed rather than
 * at its tail. Nothing refuses such a drawing — `sprite_pixels_unique` allows
 * exactly one of it published — so the head of « by colour » can hold a single
 * blank square, which is a small enough price for an arithmetic this short.
 */
const colorKeyExpression = sql.raw(
  `((max(${SPRITE_COLOR_SPECTRUM.map(
    (char, rank) =>
      `((length("pixels") - length(replace("pixels", '${char}', ''))) * ${COLOR_RANK_RADIX} + ${SPRITE_COLOR_SPECTRUM.length - 1 - rank})`,
  ).join(', ')})) % ${COLOR_RANK_RADIX})`,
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
    // What the search matches: the title folded by `searchKey` in
    // `@repo/contract/sprite`, the function the query goes through too. Its own
    // column because the slug, which the search used to read, stays put on a
    // retitle — and a renamed sprite went on answering to its old name. This
    // one moves with the title. No default, so that an insert which forgets it
    // is a type error rather than a sprite nobody can find.
    searchKey: text('search_key').notNull(),
    // The drawing: 64 characters, one per pixel, read row by row. Deliberately
    // no CHECK — expressing "64 characters from an eleven-symbol alphabet" in
    // SQLite takes a `glob` pattern no reader would thank us for, and the zod
    // schema in `@repo/contract` is where that rule is legible. Unique, though:
    // see `sprite_pixels_unique` below.
    pixels: text('pixels').notNull(),
    // Generated rather than written, and virtual rather than stored: SQLite
    // computes it from `pixels` on the way out, so an edited drawing cannot
    // leave a stale key behind, no service has to remember to recompute one,
    // and the migration that adds the column has no row to backfill. The index
    // below still holds the computed values, so the sort walks it like the
    // other two rather than scanning.
    colorKey: integer('color_key')
      .notNull()
      .generatedAlwaysAs(colorKeyExpression, { mode: 'virtual' }),
    category: text('category', { enum: SPRITE_CATEGORIES }).notNull(),
    // Published or draft, and no CHECK to go with it — the one column of this
    // table whose vocabulary the database does not hold. SQLite cannot add a
    // table constraint in place, so drizzle-kit answers one by recreating the
    // table: `create table __new_sprite`, `insert into __new_sprite(…) select
    // … from sprite`, drop, rename. That INSERT lists every column, `color_key`
    // included — and `color_key` is generated, which SQLite refuses to insert
    // into. The migration would not run. So the vocabulary is held by
    // `spriteStatusInput` on the way in and by `text({ enum })` in the types,
    // and the same is true of anything else this table is ever constrained by.
    //
    // Defaulting to published is what makes this column free to add: the rows
    // already there keep the only state they have ever had.
    status: text('status', { enum: SPRITE_STATUSES })
      .notNull()
      .default(SPRITE_PUBLISHED),
    // The licence the author released the drawing under, stamped by the same
    // write that puts the sprite in the world and never moved again. Null while
    // it is a draft: a sprite nobody can reach has been licensed to nobody.
    //
    // A column rather than a constant every reader could import from
    // `@repo/contract`, because what it records is not the rule but this
    // author's release under the rule as it stood that day. A licence that
    // changes for new sprites must not change under the ones already out there,
    // and a row carrying its own is the only thing that can say which it was.
    //
    // No CHECK, for the reason `status` gives just above — this table can no
    // longer take a table constraint. `SPRITE_LICENSE` on the way in is the
    // vocabulary, and it is written by `@repo/api` alone: nothing a client
    // sends reaches this column.
    license: text('license'),
    /**
     * The sprite this one was drawn on top of — « start from this drawing »,
     * recorded rather than forgotten. Null for a sprite drawn from an empty
     * artboard, which is most of them.
     *
     * `set null` rather than `cascade`: a fork is its author's own drawing from
     * the moment it exists, and deleting the original must not delete the work
     * of everyone who started from it. What is lost is the parentage alone.
     *
     * Self-referencing, so drizzle needs the return type spelled out — the
     * table is being defined by the very expression the callback closes over,
     * and TypeScript cannot infer a column of a table it is still inferring.
     */
    forkedFromId: text('forked_from_id').references(
      (): AnySQLiteColumn => sprite.id,
      { onDelete: 'set null' },
    ),
    /**
     * Who drew it, or null.
     *
     * Nullable because of the drawings this gallery inherited: the sprites of
     * the version that came before it were made under a single shared account
     * nobody signed into, and carrying that account over would have been
     * inventing an author rather than recording one. They were carried over by
     * a one-off script, since deleted, with no author at all — which is the
     * honest shape: the drawing is here, the person who made it is not on file.
     *
     * The whole read path in `@repo/api` therefore reaches `user` through a
     * `left join` rather than an inner one, and `spriteColumns` hands the
     * browser `author: null` for these rows. Two consequences worth knowing:
     * `readableSprites` asks `user.banned_at is null`, which an absent row
     * answers on its own — an authorless sprite is readable, and only its own
     * ban takes it out; and every notification addressed to an author is simply
     * not raised, there being nobody to raise it to. A like on one of these
     * still counts, it just tells no one.
     *
     * The state is not permanent: `sprite.claim` in `@repo/api` is the one write
     * that moves this column after the fact, and it moves it in one direction —
     * `is null` sits in its WHERE, so a drawing gains an author once and there
     * is no procedure that transfers one.
     *
     * `cascade` still, for the rows that do have an author: closing an account
     * takes its drawings with it, and null is what a row *was written as*
     * rather than what deleting one leaves behind.
     */
    authorId: text('author_id').references(() => user.id, {
      onDelete: 'cascade',
    }),
    // Denormalised on purpose: the feed is ordered by it and paginated with a
    // keyset, and neither works on a `count(*)` computed per page. `spriteLike`
    // stays the source of truth — every write moves both, in one transaction.
    likeCount: integer('like_count').notNull().default(0),
    /**
     * When a moderator took this drawing out of the world, or null.
     *
     * A column of its own rather than a third `status`, and the partial index
     * below is the reason: `sprite_pixels_unique` is scoped to
     * `status = 'published'`, so a banned sprite that stopped being published
     * would hand its drawing back to the pool — and « redraw it exactly » is
     * the first thing a ban has to refuse. Orthogonal, the row keeps its
     * status, and the 8×8 stays claimed.
     *
     * Two more reasons, both about the author. `listSpritesByAuthor` opens
     * drafts to whoever wrote them, so a third status would show a banned
     * sprite to the one person it is being hidden from; and `publishSprite`
     * has no guard against moving backwards into `published`.
     *
     * A timestamp rather than a flag, and nobody's name beside it: it costs
     * the same to store, and « when » is the one thing anyone reading this
     * table later wishes they had. It is not a register — see
     * `@repo/api`'s `visibility.ts` for what the column is actually read for.
     *
     * No index, for the reason `status` gives further down: two values of which
     * one is nearly every row is nothing to walk. The ordering indexes carry it
     * as a row-by-row filter, exactly as they carry the status.
     */
    bannedAt: integer('banned_at', FEED_TIMESTAMP),
    // When the sprite appeared, which is not always when its row was written:
    // `publishSprite` stamps it again, a drawing set aside having appeared
    // nowhere until then. The three ordering indexes below are built on it, so
    // this is also the column the whole gallery is read through.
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
    // The same thing for « recent », whose keyset drops the like count
    // and so cannot walk the index above: its leading column is the one that
    // sort ignores. « At random » has no index and cannot have one — its order
    // is an expression over a seed the request brings with it, so neither the
    // ORDER BY nor the keyset's WHERE can be walked, and every one of its pages
    // scans and sorts the table whole. The one sort whose cost grows with the
    // feed rather than with the page.
    index('sprite_created_at_id_idx').on(table.createdAt, table.id),
    // And the same again for « by colour », whose key leads with the rank the
    // column above holds. Indexing a virtual column is what keeps that sort off
    // the scan « at random » cannot avoid: SQLite stores the computed value
    // here even though the column itself is computed on read.
    index('sprite_color_key_created_at_id_idx').on(
      table.colorKey,
      table.createdAt,
      table.id,
    ),
    index('sprite_category_idx').on(table.category),
    // Walked in one direction only: from a sprite to the drawings made out of
    // it — the count under the fiche, and the list behind that count. Nothing
    // ever reads it the other way, a fork knowing its parent by primary key.
    index('sprite_forked_from_id_idx').on(table.forkedFromId),
    // No index on `status`, and none of the three above prefixed by it: two
    // values of which one is nearly every row is nothing to walk. The feed
    // carries `status = 'published'` as a filter the ordering indexes apply row
    // by row — which is also what leaves them usable by « my sprites », whose
    // ordering is the same and whose filter is not.
    // The service picks a free slug before inserting, so this fires only on a
    // race between two writers. It is still what makes "unique" true rather
    // than merely intended — and what a reader of the schema learns it from.
    //
    // Global, where the drawing's uniqueness below is not: a slug is an
    // identity, handed out once and never moved, and a draft has one from the
    // moment it exists — its author can already follow it. Scoping it to
    // published rows would mean re-claiming an address at publication, and two
    // drafts of one author sharing the address their preview is read at.
    uniqueIndex('sprite_slug_unique').on(table.slug),
    // One drawing, one *published* sprite — across the whole table, not per
    // author: the point is a gallery where no two tiles look alike, and
    // « someone has drawn it already » is the answer either way.
    //
    // Partial, because uniqueness is a claim on the gallery and a draft makes
    // none: two authors may hold the same drawing set aside, and the collision
    // is raised at the moment one of them publishes. The predicate is a literal
    // rather than a drizzle condition for the reason `categoryCheck` gives — an
    // index is compiled once, and a bound `?` in one is never true.
    //
    // The column holds the drawing verbatim and its alphabet has no case, so
    // equality on the text *is* equality on the image: two rows collide exactly
    // when they would render the same 8×8. The service looks the drawing up
    // before writing, for the same reason `claimSlug` does — this index is the
    // backstop for a race, and what makes the rule true rather than intended.
    uniqueIndex('sprite_pixels_unique')
      .on(table.pixels)
      .where(sql.raw(`"status" = '${SPRITE_PUBLISHED}'`)),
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
    // « Who liked it », in the order that list is read — the newest first, the
    // reader's id closing a key two likes can otherwise tie on. The primary key
    // above finds a sprite's likes but says nothing about their order, so
    // without this every page of the dialog would sort the whole set again.
    // Column for column with the ORDER BY, and ascending for the reason the
    // feed's own indexes are: SQLite walks an ascending index backwards.
    index('sprite_like_sprite_id_created_at_user_id_idx').on(
      table.spriteId,
      table.createdAt,
      table.userId,
    ),
  ],
);

/**
 * What a published sprite *means*, as the search compares it: its drawing and its
 * title, each read by `apps/search` into a vector of its own. Apart, so that how
 * much one weighs beside the other is a constant to change rather than a gallery
 * to read again.
 *
 * Also the queue of the ones still to read, without a second table to keep in
 * step: a sprite is waiting when it has no row here, or when the row was made
 * from another title or by another model than the current one. Nothing has to be
 * enqueued when a sprite is written, so nothing can be forgotten — see
 * `@repo/api`'s `embedding.ts`.
 *
 * Its own table rather than columns of `sprite`: three kilobytes a row that no
 * other read wants, and which every scan of the feed would step over.
 */
export const spriteEmbedding = sqliteTable(
  'sprite_embedding',
  {
    spriteId: text('sprite_id')
      .primaryKey()
      .references(() => sprite.id, { onDelete: 'cascade' }),
    // The drawing. 768 floats, little-endian, as `apps/search` sent them.
    vector: blob('vector', { mode: 'buffer' }).notNull(),
    // Taken off the score of this drawing, whatever the query: some look a
    // little like everything, and this is by how much.
    bias: real('bias').notNull(),
    // The same two for the title. Null on the rows from when the drawing and the
    // title shared one vector, which are waiting to be read again.
    titleVector: blob('title_vector', { mode: 'buffer' }),
    titleBias: real('title_bias'),
    // What the vector was made from, which is what tells a stale one.
    title: text('title').notNull(),
    model: text('model').notNull(),
    embeddedAt: integer('embedded_at', FEED_TIMESTAMP).notNull(),
  },
  // The server keeps the vectors in memory and asks for the ones newer than the
  // last it saw.
  (table) => [index('sprite_embedding_embedded_at_idx').on(table.embeddedAt)],
);

/**
 * Other words for a title, that the search matches as it matches the title:
 * « Megot » is found by « cigarette » through here. Never shown to anyone.
 *
 * Keyed by `sprite.search_key` rather than by sprite, which makes it a cache as
 * much as a table: every « Cat » in the gallery is one question asked once, and
 * a title that leaves and comes back is already answered. That is also why
 * nothing deletes from it. A title without a row, or with one from an older
 * version of the question, is waiting to be asked about — the same queue without
 * a queue as `sprite_embedding`.
 */
export const titleTag = sqliteTable('title_tag', {
  titleKey: text('title_key').primaryKey(),
  // Each folded by `searchKey`, a space between them. Empty when there was
  // nothing to say, which is an answer too and not to be asked for again.
  tags: text('tags').notNull(),
  version: text('version').notNull(),
});

export type Sprite = typeof sprite.$inferSelect;
export type SpriteLike = typeof spriteLike.$inferSelect;
