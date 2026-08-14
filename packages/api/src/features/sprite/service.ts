import { db } from '@repo/db';
import { sprite, spriteLike, user } from '@repo/db/schema';
// The request's translator, handed down from the router: these messages are
// shown as-is by the client, so they belong in the shared wording like any
// other string — but in the locale *this* request asked for.
import type { TranslateFn } from '@repo/i18n';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, exists, like, lt, ne, or, sql } from 'drizzle-orm';
import type { SQL, SQLWrapper } from 'drizzle-orm';
import {
  SLUG_MAX_LENGTH,
  SPRITE_LICENSE,
  SPRITE_PUBLISHED,
  spriteId,
} from '@repo/contract/sprite';
import {
  COLOR_CURSOR_PREFIX,
  SHUFFLE_MODULUS,
  cursorColorKey,
  cursorLikeCount,
  cursorShuffleKey,
} from '#features/sprite/schema';
import type { Sprite } from '@repo/db/schema';
import type {
  CreateSpriteInput,
  ListSpritesInput,
  SpriteSort,
  UpdateSpriteInput,
} from '@repo/contract/sprite';

/** The handle drizzle hands to a `db.transaction` callback. */
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// None of the ordering columns is unique on its own, so a cursor carries the
// whole key of the row it was cut from — one field per column, in the order the
// feed reads them.
const CURSOR_SEPARATOR = '|';

/**
 * One column of an ordering key, and the two directions a cursor travels it.
 *
 * A sort is nothing but a list of these: the ORDER BY reads their `column`, the
 * cursor is their `encode` joined, and the WHERE clause of the next page is
 * their `decode` compared back against the same columns.
 */
type CursorField = {
  /** What the feed is ordered by, and what the next page's WHERE compares. */
  column: SQLWrapper;
  /** The row's value, on its way into the cursor. */
  encode: (row: CursorRow) => string;
  /** …and back out of it. `undefined` when the field is not what it claims. */
  decode: (raw: string) => unknown;
};

const likeCountField: CursorField = {
  column: sprite.likeCount,
  encode: (row) => String(row.likeCount),
  decode: (raw) => {
    const parsed = cursorLikeCount.safeParse(raw);

    return parsed.success ? parsed.data : undefined;
  },
};

const createdAtField: CursorField = {
  column: sprite.createdAt,
  encode: (row) => row.createdAt.toISOString(),
  decode: (raw) => {
    const parsed = new Date(raw);

    // The one field that guards itself, `NaN` being unrepresentable.
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  },
};

/**
 * The rank of the colour a sprite is mostly made of — `@repo/db` generates the
 * column from `SPRITE_COLOR_SPECTRUM`, and this reads it back.
 */
const colorKeyField: CursorField = {
  column: sprite.colorKey,
  // Off the ordering key the SELECT brought back rather than off the sprite:
  // the column is not one of the fields a reader is shown — see `sortKeyColumn`.
  // Marked, because « populaires » writes a small integer here too.
  encode: (row) => `${COLOR_CURSOR_PREFIX}${row.sortKey}`,
  decode: (raw) => {
    const parsed = cursorColorKey.safeParse(raw);

    return parsed.success ? parsed.data : undefined;
  },
};

const idField: CursorField = {
  column: sprite.id,
  encode: (row) => row.id,
  decode: (raw) => (spriteId.safeParse(raw).success ? raw : undefined),
};

/**
 * The shuffle a caller who asked for none gets: an arbitrary constant — the
 * multiplier of the historical glibc generator, picked for being nothing in
 * particular. A feed shuffled the same way every time is still a shuffled feed,
 * and it keeps `seed` optional rather than making « au hasard » fail without one.
 */
const DEFAULT_SHUFFLE_SEED = 1_103_515_245;

/**
 * Spreads a seed across the modulus, in JS because the product overflows a
 * double. Multiplying by a constant coprime with a prime is a bijection, so
 * distinct seeds stay distinct — and a small one, which the reader is as free
 * to type into the URL as any other, stops being small. Without this step
 * `rowid * seed` would not wrap for a seed of 2, and « au hasard » would answer
 * the feed in reverse insertion order.
 */
const SHUFFLE_SPREAD = 2_654_435_761n;

/**
 * « Au hasard », as something SQLite can order by.
 *
 * `random()` cannot do it: it draws a new value per row and per statement, so
 * the second page would be cut from a different order than the first, and the
 * reader would see rows twice or never. This does the opposite — the key is a
 * function of the row and of the seed, so the shuffle stays put for as long as
 * the reader scrolls it, and comes back identical to whoever they send the URL to.
 *
 * Squared because a multiplication alone is not a shuffle: `rowid * seed % p`
 * over consecutive rowids is an arithmetic progression, and sorting one barely
 * moves the rows. Squaring it modulo the prime scrambles them, and stays
 * injective over any row count this will ever hold: two rows collide only if
 * `x₁ ≡ -x₂ (mod p)`, and since the multiplier is coprime with `p` that needs
 * `rowid₁ + rowid₂` itself to be a multiple of it — two billion rows.
 *
 * `rowid` rather than the uuid `id`, because the arithmetic needs an integer
 * and SQLite has no hash function to turn text into one. It is an implicit
 * column here, the primary key being text, and `VACUUM` may renumber it: the
 * feed is reshuffled then, which is the one thing this ordering does not mind.
 */
function shuffleKey(seed: number): SQL<number> {
  const multiplier = Number(
    (BigInt(seed) * SHUFFLE_SPREAD) % BigInt(SHUFFLE_MODULUS),
  );
  // Restated rather than named: SQLite has nowhere to put an intermediate, and
  // the widest value here — `rowid · multiplier` — still fits its 64-bit integer.
  const spread = sql`((${sprite}."rowid" * ${multiplier}) % ${SHUFFLE_MODULUS})`;

  return sql<number>`((${spread} * ${spread}) % ${SHUFFLE_MODULUS})`;
}

function shuffleField(seed: number): CursorField {
  return {
    column: shuffleKey(seed),
    // The key itself, not the id it was computed from. Carrying the id instead
    // would mean re-deriving the key with a subquery on the next page, and a
    // subquery over a row its author deleted mid-scroll answers NULL — which
    // compares false and ends the feed on the reader without saying so.
    encode: (row) => String(row.sortKey),
    decode: (raw) => {
      const parsed = cursorShuffleKey.safeParse(raw);

      return parsed.success ? parsed.data : undefined;
    },
  };
}

/**
 * The ordering key as a column of the page, for the sorts whose key is not one.
 *
 * « Au hasard » orders by an expression over `rowid`, and « par couleur » by a
 * column `spriteColumns` does not carry — a rank the reader is never shown — so
 * both have to bring their key back for the cursor to be cut from it. The other
 * two read theirs off the sprite and select a literal `null` here: one word in
 * the SELECT list, against an expression the query would otherwise compute for
 * nothing.
 */
function sortKeyColumn(sort: SpriteSort, seed: number): SQL<number | null> {
  switch (sort) {
    case 'random':
      return shuffleKey(seed);
    case 'color':
      return sql<number>`${sprite.colorKey}`;
    case 'likes':
    case 'recent':
      return sql<number | null>`null`;
  }
}

/** The ordering key of each sort, most significant column first. */
function cursorFields(sort: SpriteSort, seed: number): CursorField[] {
  switch (sort) {
    case 'likes':
      return [likeCountField, createdAtField, idField];
    case 'recent':
      // Two rows written in the same millisecond share a `created_at`, so the
      // id closes the key here as it does above.
      return [createdAtField, idField];
    case 'color':
      // Ten ranks over the whole feed, so this is the key that ties the most —
      // and the two columns behind it decide the order *inside* a colour, which
      // is « les plus récents » again.
      return [colorKeyField, createdAtField, idField];
    case 'random':
      // Nothing to close: `rowid` is unique and the shuffle keeps it so.
      return [shuffleField(seed)];
  }
}

function encodeCursor(row: CursorRow, fields: CursorField[]) {
  return fields.map((field) => field.encode(row)).join(CURSOR_SEPARATOR);
}

function decodeCursor(cursor: string, fields: CursorField[], t: TranslateFn) {
  const parts = cursor.split(CURSOR_SEPARATOR);
  const values = fields.map((field, index) =>
    field.decode(
      // Split from the left, one part per field: the last takes the remainder,
      // so a stray separator inside it cannot silently truncate the value.
      index === fields.length - 1
        ? parts.slice(index).join(CURSOR_SEPARATOR)
        : (parts[index] ?? ''),
    ),
  );

  // Every field is checked against what the WHERE clause will do with it, not
  // merely for being present. SQLite compares whatever it is handed and rejects
  // nothing, so a cursor of the wrong shape would not fail — it would silently
  // match a different page. This is the only place that shape is enforced.
  if (values.some((value) => value === undefined)) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: t('error.sprite.malformedCursor'),
    });
  }

  return values;
}

/**
 * « Strictly after the cursor », lexicographically over the ordering key: the
 * first column that differs decides, and every column before it has to match.
 *
 * One branch per field, which is what makes a two-column key and a
 * three-column one the same code.
 */
function afterCursor(fields: CursorField[], values: unknown[]) {
  return or(
    ...fields.map((field, index) =>
      and(
        ...fields
          .slice(0, index)
          .map((previous, position) => eq(previous.column, values[position])),
        lt(field.column, values[index]),
      ),
    ),
  );
}

/**
 * Whether the reader has liked the sprite of the row being selected.
 *
 * Signed out there is nothing to correlate against, so no subquery is emitted
 * at all — the button renders as a link to sign-in either way.
 */
function likedBy(viewerId: string | undefined): SQL<boolean> {
  if (!viewerId) {
    // `0`, not `false`: SQLite has no boolean type, and the driver hands back
    // whatever the column expression produced. Without the `mapWith` the field
    // would be typed `boolean` and be the number 0 — false in a condition, but
    // `0` on the wire and in the client's props.
    return sql`0`.mapWith(Boolean);
  }

  return exists(
    db
      .select({ one: sql`1` })
      .from(spriteLike)
      .where(
        and(
          eq(spriteLike.spriteId, sprite.id),
          eq(spriteLike.userId, viewerId),
        ),
      ),
  ).mapWith(Boolean);
}

/**
 * The columns a sprite is read through, wherever it is read — the feed, one
 * author's list, a single address. `likedBy` is the one that varies, and it
 * varies with the reader rather than with the query.
 */
function spriteColumns(viewerId: string | undefined) {
  return {
    id: sprite.id,
    title: sprite.title,
    slug: sprite.slug,
    pixels: sprite.pixels,
    category: sprite.category,
    // Always `published` on the feed and on a stranger's read — the queries
    // below see to that — so this is only ever news on « mes sprites » and on
    // the author's own preview of a draft.
    status: sprite.status,
    // Null on a draft, and so on nothing anyone but its author ever reads —
    // which is what the page beside it says by printing no licence at all.
    license: sprite.license,
    likeCount: sprite.likeCount,
    createdAt: sprite.createdAt,
    authorId: sprite.authorId,
    // Only the display name: nothing public may carry the email.
    authorName: user.name,
    likedByMe: likedBy(viewerId),
  };
}

type SpriteRow = Pick<
  Sprite,
  | 'id'
  | 'title'
  | 'slug'
  | 'pixels'
  | 'category'
  | 'status'
  | 'license'
  | 'likeCount'
  | 'createdAt'
  | 'authorId'
> & { authorName: string; likedByMe: boolean };

/**
 * The last row of a page, as the cursor cut from it needs to see it: the sprite,
 * plus the ordering key the SELECT computed when the sort has no column to hold
 * it. `null` for the two sorts that do — they never read it.
 */
type CursorRow = SpriteRow & { sortKey: number | null };

function toSpriteItem(row: SpriteRow) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    pixels: row.pixels,
    category: row.category,
    status: row.status,
    license: row.license,
    likeCount: row.likeCount,
    likedByMe: row.likedByMe,
    // Serialised here rather than left as a `Date`: without a transformer the
    // client receives a string either way, so the type may as well say so.
    createdAt: row.createdAt.toISOString(),
    author: { id: row.authorId, name: row.authorName },
  };
}

/** One sprite, however it was reached. The feed and the public page agree. */
export type SpriteListItem = ReturnType<typeof toSpriteItem>;

/**
 * « The title contains this », compared on the slug.
 *
 * Not on `title`: SQLite's LIKE folds ASCII case and nothing else — no accents,
 * no collation to borrow — so « chateau » would not find « Château » there. The
 * slug is the title already folded, and `fold` is the very function that
 * produced it, so both sides of the comparison speak one alphabet. Neither `%`
 * nor `_` survives `fold`, so the pattern has nothing to escape against — the
 * same reason `claimSlug` gives further down.
 *
 * A query that folds away to nothing — punctuation, emoji, a script this strips
 * — filters on nothing rather than on the empty string, which every slug
 * contains.
 */
function matchesQuery(q: string | undefined) {
  const folded = q ? fold(q) : '';

  return folded ? like(sprite.slug, `%${folded}%`) : undefined;
}

/**
 * Keyset pagination over the ordering key the sort names — all of them read
 * DESC. Unlike an offset, it stays correct when rows are inserted while the
 * reader is scrolling: the page after the cursor is always the page after the
 * *row*, never a shifted window.
 *
 * A like landing mid-scroll can still move a sprite across the cursor, so the
 * reader may see it twice or not at all — the price of a ranking that changes
 * under the reader, and the reason the client never re-sorts on a like. « Par
 * couleur » pays it too, and for the same shape of reason: `sprite.color_key` is
 * generated from the drawing, so an author editing theirs mid-scroll moves it
 * between two of the reader's pages. « Les plus récents » and « au hasard » are
 * the two that are immune: neither key moves once the row is written. A row
 * *deleted* mid-scroll costs the reader nothing under any of the four — every
 * cursor is cut from values, never from a row it has to find again.
 */
async function querySprites({
  category,
  q,
  sort,
  seed = DEFAULT_SHUFFLE_SEED,
  limit,
  cursor,
  authorId,
  viewerId,
  includeDrafts,
  t,
}: ListSpritesInput & {
  authorId?: string;
  viewerId?: string;
  /**
   * Whether the caller is entitled to the sprites their author set aside.
   *
   * A parameter of the service and not of `listSpritesInput`: the answer is the
   * procedure's, never the request's. Required rather than defaulted, so a
   * third way of listing sprites has to say which of the two it is.
   */
  includeDrafts: boolean;
  t: TranslateFn;
}) {
  const fields = cursorFields(sort, seed);
  const after = cursor
    ? afterCursor(fields, decodeCursor(cursor, fields, t))
    : undefined;

  const rows = await db
    .select({ ...spriteColumns(viewerId), sortKey: sortKeyColumn(sort, seed) })
    .from(sprite)
    .innerJoin(user, eq(sprite.authorId, user.id))
    .where(
      and(
        category ? eq(sprite.category, category) : undefined,
        // A filter like the category, not an ordering: the cursor is cut from
        // the sort's own key either way, so all three still paginate.
        matchesQuery(q),
        authorId ? eq(sprite.authorId, authorId) : undefined,
        // Constant across the pages of one feed, so the keyset is untouched by
        // it: a cursor still points at the row it was cut from.
        includeDrafts ? undefined : eq(sprite.status, SPRITE_PUBLISHED),
        after,
      ),
    )
    .orderBy(...fields.map((field) => desc(field.column)))
    // One row past the page: its presence is what tells us there is a next one.
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page.at(-1);

  return {
    items: page.map(toSpriteItem),
    nextCursor: hasMore && last ? encodeCursor(last, fields) : null,
  };
}

export function listSprites(
  input: ListSpritesInput & { viewerId?: string; t: TranslateFn },
) {
  // The search and the suggestions come through here too, so a draft is out of
  // all three at once.
  return querySprites({ ...input, includeDrafts: false });
}

export function listSpritesByAuthor(
  input: ListSpritesInput & { authorId: string; t: TranslateFn },
) {
  // The author is the reader here, so the two ids are the same one — and the
  // one list where a draft belongs, since this is where it is worked on.
  return querySprites({
    ...input,
    viewerId: input.authorId,
    includeDrafts: true,
  });
}

/**
 * One sprite by its address — the page a slug actually leads to.
 *
 * Public, and the only read that is: a slug is what an author hands around, so
 * the page behind it has to open for someone who has never signed in. The
 * session is still read when there is one, because it is what fills in
 * `likedByMe` — and, now, what opens a draft to the one person entitled to it.
 *
 * A draft read by anyone else takes the same `NOT_FOUND` as an address nobody
 * claimed. Deliberately the same: telling a visitor that the sprite exists but
 * is not theirs to see is telling them that it exists.
 */
export async function getSpriteBySlug({
  slug,
  viewerId,
  t,
}: {
  slug: string;
  viewerId?: string;
  t: TranslateFn;
}) {
  const [row] = await db
    .select(spriteColumns(viewerId))
    .from(sprite)
    .innerJoin(user, eq(sprite.authorId, user.id))
    .where(
      and(
        eq(sprite.slug, slug),
        // `or` drops an `undefined` branch, so a visitor with no session reads
        // exactly « published only » rather than a condition with a hole in it.
        or(
          eq(sprite.status, SPRITE_PUBLISHED),
          viewerId ? eq(sprite.authorId, viewerId) : undefined,
        ),
      ),
    )
    .limit(1);

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.sprite.notFound'),
    });
  }

  return toSpriteItem(row);
}

/** The edit form's loader: scoped to the owner, so a foreign id reads as 404. */
export async function getOwnedSprite({
  id,
  userId,
  t,
}: {
  id: string;
  userId: string;
  t: TranslateFn;
}) {
  const [row] = await db
    .select({
      id: sprite.id,
      title: sprite.title,
      // Read-only for the form, which never sends it back: the edit screen
      // shows the author the address their sprite ended up with.
      slug: sprite.slug,
      pixels: sprite.pixels,
      category: sprite.category,
      // A field of the form like the others, and the only place its value can
      // come from: the edit screen opens on the status the sprite is in.
      status: sprite.status,
    })
    .from(sprite)
    .where(and(eq(sprite.id, id), eq(sprite.authorId, userId)))
    .limit(1);

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.sprite.notFound'),
    });
  }

  return row;
}

const FALLBACK_SLUG = 'sprite';

/**
 * A title reduced to `[a-z0-9-]` — lowercase, unaccented, ASCII.
 *
 * Split out of `slugify` because the search below needs the folding without the
 * fallback: a query that reduces to nothing has to stay nothing, where an
 * address has to be something.
 */
export function fold(title: string): string {
  return (
    title
      // Neither ligature decomposes under NFD, and the wording is French: « cœur »
      // has to become « coeur » rather than « c-ur ».
      .replace(/œ/g, 'oe')
      .replace(/æ/g, 'ae')
      // NFD splits an accented letter into its base plus a combining mark, and
      // `Mn` — nonspacing mark — is exactly what that split produces. « château »
      // becomes « chateau ».
      .normalize('NFD')
      .replace(/\p{Mn}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, SLUG_MAX_LENGTH)
      // The truncation above can land in the middle of a separator.
      .replace(/-+$/g, '')
  );
}

/**
 * The address a title gets.
 *
 * Exported for the tests, which is also the honest description of it: the rule
 * is worth pinning down, and nothing else calls it.
 */
export function slugify(title: string): string {
  // A title of nothing but emoji, or of a script `fold` strips entirely, reduces
  // to the empty string — which is not an address. The suffixing in `claimSlug`
  // turns the second such title into `sprite-2`.
  return fold(title) || FALLBACK_SLUG;
}

/**
 * The first free slug for a title, claimed inside the caller's transaction.
 *
 * One SELECT rather than a retry loop on the unique constraint: branching on a
 * violation would mean matching `UNIQUE constraint failed: sprite.slug`, the
 * very driver string `lib/trpc.ts` exists to keep off a reader's screen. The
 * index behind it is the backstop for a race, not the mechanism.
 */
async function claimSlug(tx: Transaction, title: string): Promise<string> {
  const base = slugify(title);

  const taken = new Set(
    (
      await tx
        .select({ slug: sprite.slug })
        .from(sprite)
        // Neither `%` nor `_` survives `slugify`, so the pattern has nothing to
        // escape against.
        .where(or(eq(sprite.slug, base), like(sprite.slug, `${base}-%`)))
    ).map((row) => row.slug),
  );

  if (!taken.has(base)) {
    return base;
  }

  // `chateau-fort` matched the scan for `chateau` without being a numbered
  // sibling of it, so only `<base>-<digits>` counts towards the next suffix.
  let next = 2;
  while (taken.has(`${base}-${next}`)) {
    next += 1;
  }

  return `${base}-${next}`;
}

/**
 * Refuses a drawing the gallery already holds, inside the caller's transaction.
 *
 * A SELECT rather than a branch on `sprite_pixels_unique`, for the reason
 * `claimSlug` gives: catching the violation would mean matching the driver's
 * `UNIQUE constraint failed: sprite.pixels`, and the author would be told about
 * an index. The index stays as the backstop — a race between two writers of the
 * same drawing dies there, as an `INTERNAL_SERVER_ERROR`.
 *
 * Published rows only, exactly like the index it backstops: a drawing set aside
 * claims nothing. Which is also why every caller asks itself first whether what
 * it is writing is published at all — a draft goes through none of this.
 *
 * `exceptId` is what makes editing a sprite without touching its drawing legal:
 * the row it would collide with is itself.
 */
async function assertPixelsFree(
  tx: Transaction,
  {
    pixels,
    exceptId,
    t,
  }: { pixels: string; exceptId?: string; t: TranslateFn },
) {
  const [taken] = await tx
    .select({ id: sprite.id })
    .from(sprite)
    .where(
      and(
        eq(sprite.pixels, pixels),
        eq(sprite.status, SPRITE_PUBLISHED),
        exceptId ? ne(sprite.id, exceptId) : undefined,
      ),
    )
    .limit(1);

  if (taken) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: t('error.sprite.duplicatePixels'),
    });
  }
}

export async function createSprite({
  input,
  authorId,
  t,
}: {
  input: CreateSpriteInput;
  authorId: string;
  t: TranslateFn;
}) {
  return db.transaction(async (tx) => {
    // A draft claims no drawing, so it is not held to one being free — the
    // check comes back when the sprite is published, in `updateSprite` or in
    // `setSpriteStatus`.
    if (input.status === SPRITE_PUBLISHED) {
      await assertPixelsFree(tx, { pixels: input.pixels, t });
    }

    // In the same transaction as the insert: SQLite admits one writer at a
    // time, so no second create can slip between the scan and the row it
    // reserves.
    //
    // Which holds only because the transaction is an immediate one — a
    // deferred `begin` takes the write lock at the first write, leaving the
    // scan below outside it and two creates of the same title free to pick the
    // same slug. libsql opens in `write` mode unless told otherwise, and
    // drizzle never tells it otherwise (it drops the config argument), so
    // `begin immediate` is what this is. Nothing here can say so out loud: the
    // driver owns the statement.
    const slug = await claimSlug(tx, input.title);

    const [row] = await tx
      .insert(sprite)
      .values({
        ...input,
        slug,
        authorId,
        // The licence is stamped by whichever write puts the sprite in the
        // world — this one when the author publishes outright, `publishSprite`
        // when they saved a draft first. Never taken from `input`: what a
        // client may say about a sprite is its title, its drawing and its
        // category, and the terms it goes out under are not up for negotiation
        // per request.
        license: input.status === SPRITE_PUBLISHED ? SPRITE_LICENSE : null,
      })
      .returning({ id: sprite.id, slug: sprite.slug });

    if (!row) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'The insert returned no row.',
      });
    }

    return row;
  });
}

export async function updateSprite({
  input,
  userId,
  t,
}: {
  input: UpdateSpriteInput;
  userId: string;
  t: TranslateFn;
}) {
  const { id, ...values } = input;

  // A transaction for the same reason `createSprite` is one: the drawing has to
  // be looked up and taken without a second writer slipping in between, and the
  // `begin immediate` libsql opens is what holds the write lock across both.
  return db.transaction(async (tx) => {
    // Ownership before the drawing, and both before the write: an id that is
    // not the caller's is a 404 whatever else is wrong with the payload, and a
    // stranger is told nothing about the sprite they cannot edit.
    const [owned] = await tx
      .select({ status: sprite.status })
      .from(sprite)
      .where(and(eq(sprite.id, id), eq(sprite.authorId, userId)))
      .limit(1);

    if (!owned) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: t('error.sprite.notFound'),
      });
    }

    // Before the UPDATE rather than after it: `sprite_pixels_unique` fires on
    // the statement itself, so a check that came later would never be reached —
    // the author would get the driver's message instead of this one.
    //
    // And only for a sprite that is out there. An edit cannot change that —
    // the input does not carry the status — so the row's own is the answer, and
    // redrawing a draft is nobody else's business.
    if (owned.status === SPRITE_PUBLISHED) {
      await assertPixelsFree(tx, { pixels: values.pixels, exceptId: id, t });
    }

    // The slug is not among `values` and is not recomputed here: it is the
    // sprite's address, and re-deriving it from a corrected title would break
    // every link already shared. Retitling is free; the address is not.
    //
    // The ownership predicate stays in the WHERE clause even though the SELECT
    // above already settled it: it costs nothing, and it is what a reader of
    // this statement alone learns the rule from.
    const [row] = await tx
      .update(sprite)
      .set(values)
      .where(and(eq(sprite.id, id), eq(sprite.authorId, userId)))
      .returning({ id: sprite.id });

    if (!row) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'The update returned no row.',
      });
    }

    return row;
  });
}

/**
 * Sends a draft out into the world — the gesture « mes sprites » offers on a row.
 *
 * The only way the status ever moves, and it moves one way. Its own procedure
 * rather than a call to `updateSprite`: that one demands the whole sprite back,
 * and a row in a list holds an id. Idempotent, publishing what is already
 * published being nothing at all — so a request the client retried is harmless.
 */
export async function publishSprite({
  id,
  userId,
  t,
}: {
  id: string;
  userId: string;
  t: TranslateFn;
}) {
  // A transaction for the reason `updateSprite` is one: publishing looks the
  // drawing up and then takes it, and no second writer may slip between.
  return db.transaction(async (tx) => {
    // Ownership first, as everywhere: an id that is not the caller's is a 404
    // whatever they meant to do with it. It brings the drawing back, which is
    // what the check below needs and what the input does not carry.
    const [owned] = await tx
      .select({ pixels: sprite.pixels, status: sprite.status })
      .from(sprite)
      .where(and(eq(sprite.id, id), eq(sprite.authorId, userId)))
      .limit(1);

    if (!owned) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: t('error.sprite.notFound'),
      });
    }

    // Where the retried request stops, written out rather than fallen into: it
    // is what keeps the UPDATE below from claiming the drawing a second time,
    // and — since that UPDATE moves a date — from carrying a sprite back to the
    // top of the feed every time a client sends the mutation again.
    if (owned.status === SPRITE_PUBLISHED) {
      return { id, status: SPRITE_PUBLISHED };
    }

    // The moment the drawing stops being the author's own business. No
    // `exceptId` to go with it: the row is still a draft, and the index this
    // backstops holds published rows alone, so it is not among the rows it
    // could collide with.
    await assertPixelsFree(tx, { pixels: owned.pixels, t });

    const [row] = await tx
      .update(sprite)
      .set({
        status: SPRITE_PUBLISHED,
        // The terms the drawing goes out under, written by the same statement
        // that sends it out. The early return above is what makes this a
        // stamp rather than a rewrite: a sprite already published keeps the
        // licence it was published under, whatever `SPRITE_LICENSE` has become
        // since.
        license: SPRITE_LICENSE,
        // The date the gallery reads the sprite by, moved to the moment it
        // enters it. « Les plus récents » is the feed's default order and this
        // is the column it walks, so a drawing set aside for three weeks would
        // otherwise arrive three weeks down a feed nobody scrolls that far —
        // published and unseen, which is the one thing publishing is for.
        //
        // Which is also why the column keeps its name: for a sprite published
        // outright — every sprite before this feature, and every sprite whose
        // author never used it — the two moments are the same one. What it
        // holds is when the sprite appeared, and a draft never appeared. The
        // date it was drawn on was shown to nobody, `updatedAt` being what
        // records that the author has been at work.
        createdAt: new Date(),
      })
      .where(and(eq(sprite.id, id), eq(sprite.authorId, userId)))
      .returning({ id: sprite.id, status: sprite.status });

    if (!row) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'The publish update returned no row.',
      });
    }

    // `updatedAt` is left to its `$onUpdate`, unlike in `setSpriteLike`: this is
    // the author acting on their own sprite, which is what that column records.
    return row;
  });
}

/**
 * Adds or removes one reader's like, and moves `sprite.likeCount` with it.
 *
 * Both halves run in one transaction, because the counter is a cache of the
 * `spriteLike` rows and the feed's ordering reads it: a write that landed in
 * only one of the two would rank the sprite wrong until someone noticed.
 */
async function setSpriteLike({
  spriteId,
  userId,
  liked,
  t,
}: {
  spriteId: string;
  userId: string;
  liked: boolean;
  t: TranslateFn;
}) {
  return db.transaction(async (tx) => {
    // Also what turns a stale id into a 404 rather than a foreign-key error.
    const [target] = await tx
      .select({ likeCount: sprite.likeCount, status: sprite.status })
      .from(sprite)
      .where(eq(sprite.id, spriteId))
      .limit(1);

    // A draft is not there to be voted on, in either direction — and its author
    // sees it in a list that renders the same card as the feed, so this is a
    // reachable request rather than a theoretical one. Ranking a sprite before
    // publishing it is exactly what the counter must not allow, and a draft
    // holds no vote to withdraw: it has never been anywhere anyone could vote.
    if (!target || target.status !== SPRITE_PUBLISHED) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: t('error.sprite.notFound'),
      });
    }

    const touched = liked
      ? await tx
          .insert(spriteLike)
          .values({ spriteId, userId })
          .onConflictDoNothing()
          .returning({ spriteId: spriteLike.spriteId })
      : await tx
          .delete(spriteLike)
          .where(
            and(
              eq(spriteLike.spriteId, spriteId),
              eq(spriteLike.userId, userId),
            ),
          )
          .returning({ spriteId: spriteLike.spriteId });

    // A double click, or a request the client retried, changes nothing here —
    // and must not drift the counter away from the rows it counts.
    if (touched.length === 0) {
      return { id: spriteId, likeCount: target.likeCount, likedByMe: liked };
    }

    const [counted] = await tx
      .update(sprite)
      .set({
        // Read-modify-write in SQL rather than in JS. SQLite admits one writer
        // at a time and this transaction holds that lock from its first write,
        // so two simultaneous likes are serialised into two increments rather
        // than racing over a value read in the application.
        likeCount: sql`${sprite.likeCount} + ${liked ? 1 : -1}`,
        // A like is not an edit. Restating the column defeats the `$onUpdate`
        // on it, which would otherwise fire on any update of the row.
        updatedAt: sql`${sprite.updatedAt}`,
      })
      .where(eq(sprite.id, spriteId))
      .returning({ likeCount: sprite.likeCount });

    if (!counted) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'The like counter update returned no row.',
      });
    }

    return { id: spriteId, likeCount: counted.likeCount, likedByMe: liked };
  });
}

export function likeSprite({
  spriteId,
  userId,
  t,
}: {
  spriteId: string;
  userId: string;
  t: TranslateFn;
}) {
  return setSpriteLike({ spriteId, userId, liked: true, t });
}

export function unlikeSprite({
  spriteId,
  userId,
  t,
}: {
  spriteId: string;
  userId: string;
  t: TranslateFn;
}) {
  return setSpriteLike({ spriteId, userId, liked: false, t });
}

export async function deleteSprite({
  id,
  userId,
  t,
}: {
  id: string;
  userId: string;
  t: TranslateFn;
}) {
  const [row] = await db
    .delete(sprite)
    .where(and(eq(sprite.id, id), eq(sprite.authorId, userId)))
    .returning({ id: sprite.id });

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.sprite.notFound'),
    });
  }

  return row;
}
