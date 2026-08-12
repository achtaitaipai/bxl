import { db } from '@repo/db';
import { sprite, spriteLike, user } from '@repo/db/schema';
// The request's translator, handed down from the router: these messages are
// shown as-is by the client, so they belong in the shared wording like any
// other string — but in the locale *this* request asked for.
import type { TranslateFn } from '@repo/i18n';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, exists, like, lt, or, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { SLUG_MAX_LENGTH, spriteId } from '@repo/contract/sprite';
import { cursorLikeCount } from '#features/sprite/schema';
import type { Sprite } from '@repo/db/schema';
import type {
  CreateSpriteInput,
  ListSpritesInput,
  UpdateSpriteInput,
} from '@repo/contract/sprite';

/** The handle drizzle hands to a `db.transaction` callback. */
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Neither the like count nor `createdAt` is unique, so the cursor carries all
// three ordering columns — the same triple the feed is ordered by.
const CURSOR_SEPARATOR = '|';

function encodeCursor(row: { likeCount: number; createdAt: Date; id: string }) {
  return [row.likeCount, row.createdAt.toISOString(), row.id].join(
    CURSOR_SEPARATOR,
  );
}

function decodeCursor(cursor: string, t: TranslateFn) {
  // Split from the left, but only twice: the id is the remainder, so a stray
  // separator inside it cannot silently truncate the value.
  const [rawLikeCount = '', rawCreatedAt = '', ...rest] =
    cursor.split(CURSOR_SEPARATOR);
  const id = rest.join(CURSOR_SEPARATOR);

  const likeCount = cursorLikeCount.safeParse(rawLikeCount);
  const createdAt = new Date(rawCreatedAt);

  // Every field is checked against what the WHERE clause will do with it, not
  // merely for being present. SQLite compares whatever it is handed and rejects
  // nothing, so a cursor of the wrong shape would not fail — it would silently
  // match a different page. This is the only place that shape is enforced.
  // `Date` is the one field that guards itself, `NaN` being unrepresentable.
  if (
    !likeCount.success ||
    Number.isNaN(createdAt.getTime()) ||
    !spriteId.safeParse(id).success
  ) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: t('error.sprite.malformedCursor'),
    });
  }

  return { likeCount: likeCount.data, createdAt, id };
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
  | 'likeCount'
  | 'createdAt'
  | 'authorId'
> & { authorName: string; likedByMe: boolean };

function toSpriteItem(row: SpriteRow) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    pixels: row.pixels,
    category: row.category,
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
 * Keyset pagination over `(like_count, created_at, id) DESC`. Unlike an offset,
 * it stays correct when rows are inserted while the reader is scrolling: the
 * page after the cursor is always the page after the *row*, never a shifted
 * window.
 *
 * A like landing mid-scroll can still move a sprite across the cursor, so the
 * reader may see it twice or not at all — the price of a ranking that changes
 * under the reader, and the reason the client never re-sorts on a like.
 */
async function querySprites({
  category,
  limit,
  cursor,
  authorId,
  viewerId,
  t,
}: ListSpritesInput & {
  authorId?: string;
  viewerId?: string;
  t: TranslateFn;
}) {
  const after = cursor ? decodeCursor(cursor, t) : undefined;

  const rows = await db
    .select(spriteColumns(viewerId))
    .from(sprite)
    .innerJoin(user, eq(sprite.authorId, user.id))
    .where(
      and(
        category ? eq(sprite.category, category) : undefined,
        authorId ? eq(sprite.authorId, authorId) : undefined,
        after
          ? or(
              lt(sprite.likeCount, after.likeCount),
              and(
                eq(sprite.likeCount, after.likeCount),
                lt(sprite.createdAt, after.createdAt),
              ),
              and(
                eq(sprite.likeCount, after.likeCount),
                eq(sprite.createdAt, after.createdAt),
                lt(sprite.id, after.id),
              ),
            )
          : undefined,
      ),
    )
    .orderBy(desc(sprite.likeCount), desc(sprite.createdAt), desc(sprite.id))
    // One row past the page: its presence is what tells us there is a next one.
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page.at(-1);

  return {
    items: page.map(toSpriteItem),
    nextCursor: hasMore && last ? encodeCursor(last) : null,
  };
}

export function listSprites(
  input: ListSpritesInput & { viewerId?: string; t: TranslateFn },
) {
  return querySprites(input);
}

export function listSpritesByAuthor(
  input: ListSpritesInput & { authorId: string; t: TranslateFn },
) {
  // The author is the reader here, so the two ids are the same one.
  return querySprites({ ...input, viewerId: input.authorId });
}

/**
 * One sprite by its address — the page a slug actually leads to.
 *
 * Public, and the only read that is: a slug is what an author hands around, so
 * the page behind it has to open for someone who has never signed in. The
 * session is still read when there is one, because it is what fills in
 * `likedByMe`.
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
    .where(eq(sprite.slug, slug))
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
 * The title, reduced to `[a-z0-9-]`.
 *
 * Exported for the tests, which is also the honest description of it: the rule
 * is worth pinning down, and nothing else calls it.
 */
export function slugify(title: string): string {
  const slug = title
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
    .replace(/-+$/g, '');

  // A title of nothing but emoji, or of a script this strips entirely, reduces
  // to the empty string — which is not an address. The suffixing below turns
  // the second such title into `sprite-2`.
  return slug || FALLBACK_SLUG;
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

export async function createSprite({
  input,
  authorId,
}: {
  input: CreateSpriteInput;
  authorId: string;
}) {
  return db.transaction(async (tx) => {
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
      .values({ ...input, slug, authorId })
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

  // The slug is not among `values` and is not recomputed here: it is the
  // sprite's address, and re-deriving it from a corrected title would break
  // every link already shared. Retitling is free; the address is not.
  //
  // Ownership lives in the WHERE clause rather than in a preceding SELECT: one
  // statement, and no window between the check and the write.
  const [row] = await db
    .update(sprite)
    .set(values)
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
      .select({ likeCount: sprite.likeCount })
      .from(sprite)
      .where(eq(sprite.id, spriteId))
      .limit(1);

    if (!target) {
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
