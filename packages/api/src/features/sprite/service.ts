import { db } from '@repo/db';
import { sprite, spriteLike, user, userProfile } from '@repo/db/schema';
// The request's translator, handed down from the router: these messages are
// shown as-is by the client, so they belong in the shared wording like any
// other string — but in the locale *this* request asked for.
import type { TranslateFn } from '@repo/i18n';
import { TRPCError } from '@trpc/server';
import {
  and,
  count,
  desc,
  eq,
  exists,
  isNull,
  inArray,
  like,
  or,
  sql,
} from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import {
  DEFAULT_SPRITE_SORT,
  SLUG_MAX_LENGTH,
  SPRITE_LICENSE,
  SPRITE_PUBLISHED,
  searchKey,
  spriteId,
} from '@repo/contract/sprite';
import { fold } from '@repo/contract/slug';
import {
  afterCursor,
  decodeCursor,
  encodeCursor,
  type CursorField,
} from '#lib/cursor';
import { toProfileAvatar } from '#features/profile/avatar';
// A like and a fork are things done to somebody's sprite, and this is where
// the app learns of them — so this is where the person they were done to is
// told. The direction is the data's own; `packages/api` has no rule against a
// feature reaching for another, unlike `apps/web`.
import { notificationBus } from '#features/notification/events';
import { notifyFork, notifyLike } from '#features/notification/service';
import {
  COLOR_CURSOR_PREFIX,
  SHUFFLE_MODULUS,
  cursorColorKey,
  cursorLikeCount,
  cursorShuffleKey,
} from '#features/sprite/schema';
import {
  aliasReadable,
  readableSprites,
  readableUsers,
  type Reader,
} from '#features/sprite/visibility';
import type { Sprite } from '@repo/db/schema';
import type {
  CountSpritesInput,
  CreateSpriteInput,
  ListSpritesInput,
  SpriteForksInput,
  SpriteLikersInput,
  SpriteSort,
  UpdateSpriteInput,
} from '@repo/contract/sprite';

/** The handle drizzle hands to a `db.transaction` callback. */
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * The feed's own row, as the cursor fields below read it.
 *
 * `CursorField` in `#lib/cursor` is generic with no default, so every field
 * here names the row it cuts from — this one for the feed, `LikerRow` further
 * down for a like.
 */
const likeCountField: CursorField<CursorRow> = {
  column: sprite.likeCount,
  encode: (row) => String(row.likeCount),
  decode: (raw) => {
    const parsed = cursorLikeCount.safeParse(raw);

    return parsed.success ? parsed.data : undefined;
  },
};

const createdAtField: CursorField<CursorRow> = {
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
const colorKeyField: CursorField<CursorRow> = {
  column: sprite.colorKey,
  // Off the ordering key the SELECT brought back rather than off the sprite:
  // the column is not one of the fields a reader is shown — see `sortKeyColumn`.
  // Marked, because « popular » writes a small integer here too.
  encode: (row) => `${COLOR_CURSOR_PREFIX}${row.sortKey}`,
  decode: (raw) => {
    const parsed = cursorColorKey.safeParse(raw);

    return parsed.success ? parsed.data : undefined;
  },
};

const idField: CursorField<CursorRow> = {
  column: sprite.id,
  encode: (row) => row.id,
  decode: (raw) => (spriteId.safeParse(raw).success ? raw : undefined),
};

/**
 * The shuffle a caller who asked for none gets: an arbitrary constant — the
 * multiplier of the historical glibc generator, picked for being nothing in
 * particular. A feed shuffled the same way every time is still a shuffled feed,
 * and it keeps `seed` optional rather than making « at random » fail without one.
 */
const DEFAULT_SHUFFLE_SEED = 1_103_515_245;

/**
 * Spreads a seed across the modulus, in JS because the product overflows a
 * double. Multiplying by a constant coprime with a prime is a bijection, so
 * distinct seeds stay distinct — and a small one, which the reader is as free
 * to type into the URL as any other, stops being small. Without this step
 * `rowid * seed` would not wrap for a seed of 2, and « at random » would answer
 * the feed in reverse insertion order.
 */
const SHUFFLE_SPREAD = 2_654_435_761n;

/**
 * « At random », as something SQLite can order by.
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

function shuffleField(seed: number): CursorField<CursorRow> {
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
 * « At random » orders by an expression over `rowid`, and « by colour » by a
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
function cursorFields(
  sort: SpriteSort,
  seed: number,
): CursorField<CursorRow>[] {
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
      // is « recent » again.
      return [colorKeyField, createdAtField, idField];
    case 'random':
      // Nothing to close: `rowid` is unique and the shuffle keeps it so.
      return [shuffleField(seed)];
  }
}

/**
 * Whether the reader has liked the sprite of the row being selected.
 *
 * Signed out there is nothing to correlate against, so no subquery is emitted
 * at all — the button renders as a link to sign-in either way.
 */
function likedBy(reader: Reader): SQL<boolean> {
  if (!reader.id) {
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
          eq(spriteLike.userId, reader.id),
        ),
      ),
  ).mapWith(Boolean);
}

/** The same table under a second name, for the correlated count below. */
const forkedSprite = alias(sprite, 'fork');

/**
 * And a third name, for the drawing an author is recognised by.
 *
 * An avatar is a sprite like any other, so reading one beside a sprite means
 * joining this table to itself. Aliased for that reason alone — nothing about
 * the row is different, and it is read through `authorAvatar` below rather than
 * through `spriteColumns`, since a byline shows the drawing and never the
 * sprite's own title or licence.
 */
const avatarSprite = alias(sprite, 'avatar_sprite');

/**
 * And a fourth, for the one row read *up* the parentage: the drawing a fork was
 * started from.
 *
 * The count below walks the same column the other way, off the same index —
 * `forked_from_id` — and this one needs none: a fork holds its parent's primary
 * key. Read on a single address alone, like the count, and for the same reason:
 * a cell in the feed names what it shows and nothing behind it.
 */
const forkParent = alias(sprite, 'fork_parent');

/**
 * That drawing as the fiche needs it — a title to print, and the address to
 * point at — or `null` when there is none.
 *
 * A function for the reason `toProfileAvatar` is one: both columns come off a
 * left join, so drizzle types them as though the row were always there, and the
 * two ways it may be missing have to be stated somewhere. They are stated here,
 * once: a sprite drawn from an empty artboard was never parented, and a fork
 * whose original has since been deleted has had its parentage set null under it.
 */
function toForkParent({
  slug,
  title,
}: {
  slug: string | null;
  title: string | null;
}) {
  return slug && title ? { slug, title } : null;
}

/**
 * How many sprites were drawn out of the one being selected.
 *
 * A correlated subquery rather than a counter column beside `like_count`: that
 * one is denormalised because the feed is *ordered* by it and a keyset cannot
 * paginate a `count(*)` — nothing orders by this one. It is read on a single
 * address, one row at a time, off an index over `forked_from_id`.
 *
 * Published forks alone. A drawing set aside is a fork nobody can open, and the
 * list behind this number serves the same rows the feed would — so counting a
 * draft here would advertise a link that leads nowhere for everyone but its
 * author. It joins the count on the day its author publishes it.
 */
function forkCount(reader: Reader): SQL<number> {
  return sql<number>`(${db
    .select({ forks: count() })
    .from(forkedSprite)
    .where(
      and(
        eq(forkedSprite.forkedFromId, sprite.id),
        eq(forkedSprite.status, SPRITE_PUBLISHED),
        aliasReadable(forkedSprite.bannedAt, reader),
        // The count and the list behind it have to agree, which is the one rule
        // this number has — so a banned fork leaves both together. The author's
        // own ban is not checked here: it would cost a join per row on a
        // correlated subquery, and `listSpriteForks` applies it where the rows
        // are actually read. The number can therefore run one ahead of the list
        // in the single case where a fork's author is closed; that is the same
        // trade the fork count already makes about a fork deleted mid-read.
      ),
    )})`.mapWith(Number);
}

/**
 * The columns a sprite is read through, wherever it is read — the feed, one
 * author's list, a single address. `likedBy` is the one that varies, and it
 * varies with the reader rather than with the query.
 *
 * Every query selecting these has to carry the same three joins: `user` for the
 * name, `userProfile` for the address the byline points at, and `avatarSprite`
 * for the drawing beside it. All three are `left`, and each for its own reason.
 *
 * `userProfile` and `avatarSprite`, because every account gets a profile — the
 * sign-up hook in `@repo/auth` mints one and migration 0009 backfilled the
 * accounts that predate it — but the hook runs *after* the `user` row is
 * written, and a failure there leaves an account without one. An inner join
 * would answer that by dropping the author's sprites out of the feed, which is
 * far worse than a byline that is not a link.
 *
 * `user` itself, because `sprite.author_id` is nullable: the drawings inherited
 * from the version before this one have no author on file. It used to be inner,
 * and the clause it carried — « a sprite whose author row is gone is a sprite
 * nothing shows » — is now the foreign key's job alone, `on delete cascade`
 * taking the drawings with the account.
 *
 * So every column below that comes from one of the three is nullable, and null
 * is read rather than papered over: on `authorHandle` and the two avatar
 * columns it means « no profile », and on `authorName` and `authorBannedAt` it
 * means « no author », which `toSpriteItem` turns into no byline at all.
 */
function spriteColumns(reader: Reader) {
  return {
    id: sprite.id,
    title: sprite.title,
    slug: sprite.slug,
    pixels: sprite.pixels,
    category: sprite.category,
    // Always `published` on the feed and on a stranger's read — the queries
    // below see to that — so this is only ever news on « my sprites » and on
    // the author's own preview of a draft.
    status: sprite.status,
    // Null on a draft, and so on nothing anyone but its author ever reads —
    // which is what the page beside it says by printing no licence at all.
    license: sprite.license,
    likeCount: sprite.likeCount,
    createdAt: sprite.createdAt,
    authorId: sprite.authorId,
    // Only the display name: nothing public may carry the email. Null together
    // with `authorId` on an inherited drawing, the left join above finding
    // nothing to name.
    authorName: user.name,
    // The address the byline links to, and the drawing it shows. Both come from
    // the joins described above, so both may be null.
    authorHandle: userProfile.handle,
    authorAvatarSeed: userProfile.avatarSeed,
    authorAvatarPixels: avatarSprite.pixels,
    // Only ever set on a row a moderator is being shown — every other reader's
    // query has already dropped it. Two columns rather than one boolean because
    // the page says which of the two happened: a drawing taken out of the
    // gallery, or an account closed with everything in it.
    bannedAt: sprite.bannedAt,
    authorBannedAt: user.bannedAt,
    likedByMe: likedBy(reader),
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
  | 'bannedAt'
> & {
  authorName: string | null;
  authorBannedAt: Date | null;
  authorHandle: string | null;
  authorAvatarSeed: number | null;
  authorAvatarPixels: string | null;
  likedByMe: boolean;
};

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
    /**
     * Why this row is one only a moderator can see, or `null`.
     *
     * A word rather than the two dates it is read from: what the page has to
     * say is which of the two happened — this drawing was taken out of the
     * gallery, or the account that drew it was closed — and a moderator acting
     * on the second from a sprite's page would be undoing the wrong ban.
     * Everyone else reads `null` here, their query having dropped the row.
     */
    banned: row.bannedAt
      ? ('sprite' as const)
      : row.authorBannedAt
        ? ('author' as const)
        : null,
    // Serialised here rather than left as a `Date`: without a transformer the
    // client receives a string either way, so the type may as well say so.
    createdAt: row.createdAt.toISOString(),
    /**
     * Who drew it, or `null` for the drawings this gallery inherited — see
     * `sprite.author_id` in `@repo/db`.
     *
     * Null on the whole object rather than a name reading « unknown », because
     * the two are different facts and only one of them is ours to state: an
     * absent author is an absent byline, and a placeholder there would be this
     * server inventing a person. What the browser draws instead is
     * `@repo/i18n`'s `sprite.card.bylineUnknown`, which is wording where the
     * absence itself is data.
     *
     * Both columns are asked about rather than just the id, and not only to
     * satisfy the compiler: they come from either side of a left join, so the
     * pair being complete is the actual question — an id naming a `user` row
     * that is not there would be a byline with no name in it.
     */
    author:
      row.authorId !== null && row.authorName !== null
        ? {
            id: row.authorId,
            name: row.authorName,
            // Null for an account with no profile row — see `spriteColumns`. The
            // byline reads it as « not a link » rather than as an error.
            handle: row.authorHandle,
            avatar: toProfileAvatar({
              avatarPixels: row.authorAvatarPixels,
              avatarSeed: row.authorAvatarSeed,
            }),
          }
        : null,
  };
}

/** One sprite, however it was reached. The feed and the public page agree. */
export type SpriteListItem = ReturnType<typeof toSpriteItem>;

/**
 * What the reader themself narrowed the feed by: the category they picked. A
 * filter rather than an ordering — the cursor is cut from the sort's own key
 * either way, so a feed still paginates under it.
 *
 * Shared with `countSprites` because the two have to be about the same rows: the
 * line above the grid says how many there are, and a filter that reached one of
 * them and not the other would print a number the grid visibly disagrees with.
 * Everything else `querySprites` narrows by — an author, a parentage, a draft —
 * is the caller's rather than the reader's, and stays there.
 */
function readerFilters({ category }: Pick<ListSpritesInput, 'category'>) {
  return category ? eq(sprite.category, category) : undefined;
}

/**
 * The SELECT behind every page of sprites, joins included — what `spriteColumns`
 * needs around it. The caller brings the WHERE and the order.
 */
function selectSprites(reader: Reader, sortKey: SQL<number | null>) {
  return (
    db
      .select({ ...spriteColumns(reader), sortKey })
      .from(sprite)
      // Left, like the two below it: a sprite may have no author at all — see
      // `spriteColumns`, and `sprite.author_id` in `@repo/db`. Which is also
      // what keeps `readableSprites` correct on such a row: it asks
      // `user.banned_at is null`, and an absent row answers that on its own.
      .leftJoin(user, eq(sprite.authorId, user.id))
      .leftJoin(userProfile, eq(sprite.authorId, userProfile.userId))
      .leftJoin(
        avatarSprite,
        and(
          eq(userProfile.avatarSpriteId, avatarSprite.id),
          // On the join and not in the WHERE: a banned face must cost its owner
          // their avatar, never their place in the list. See `aliasReadable`.
          aliasReadable(avatarSprite.bannedAt, reader),
        ),
      )
  );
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
 * between two of the reader's pages. « Recent » and « at random » are
 * the two that are immune: neither key moves once the row is written. A row
 * *deleted* mid-scroll costs the reader nothing under any of the four — every
 * cursor is cut from values, never from a row it has to find again.
 */
async function querySprites({
  category,
  ids,
  sort,
  seed = DEFAULT_SHUFFLE_SEED,
  limit,
  cursor,
  authorId,
  forkedFromId,
  likedByUserId,
  reader,
  includeDrafts,
  t,
}: ListSpritesInput & {
  /** Narrows the list to these — what a search found, read in another order. */
  ids?: string[];
  authorId?: string;
  /**
   * Narrows the list to the sprites drawn out of one drawing — the fiche's own
   * list of forks. A filter like the category above, so the keyset is untouched
   * by it and the list paginates like every other.
   */
  forkedFromId?: string;
  /**
   * Narrows the list to the sprites one reader has liked — the second tab of a
   * profile. A filter like the two above, and deliberately not an ordering: the
   * tab is read with the same four sorts as the feed, so « recent »
   * here means the newest *sprites* somebody liked rather than the ones they
   * liked most recently. The keyset stays cut from the sprite's own columns,
   * which is what lets the tab paginate at all.
   */
  likedByUserId?: string;
  reader: Reader;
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
    ? afterCursor(
        fields,
        decodeCursor(cursor, fields, t('error.sprite.malformedCursor')),
      )
    : undefined;

  const rows = await selectSprites(reader, sortKeyColumn(sort, seed))
    .where(
      and(
        readerFilters({ category }),
        ids ? inArray(sprite.id, ids) : undefined,
        authorId ? eq(sprite.authorId, authorId) : undefined,
        forkedFromId ? eq(sprite.forkedFromId, forkedFromId) : undefined,
        likedByUserId
          ? likedBy({ id: likedByUserId, isModerator: false })
          : undefined,
        // Constant across the pages of one feed, so the keyset is untouched by
        // it: a cursor still points at the row it was cut from.
        includeDrafts ? undefined : eq(sprite.status, SPRITE_PUBLISHED),
        // …and constant for the same reason, which is what lets a banned sprite
        // vanish from a feed somebody is halfway through without breaking the
        // cursor they are holding: it was cut from values, never from a row the
        // next page has to find again.
        readableSprites(reader),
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
  input: ListSpritesInput & { reader: Reader; t: TranslateFn },
) {
  return querySprites({ ...input, includeDrafts: false });
}

/** A search read in one of the feed's own orders. See `search.ts`. */
export function listSpritesAmong(
  input: ListSpritesInput & { ids: string[]; reader: Reader; t: TranslateFn },
) {
  return querySprites({ ...input, includeDrafts: false });
}

/**
 * These sprites, in the order they are named — the one ordering no column holds,
 * a search having worked it out. Whoever calls this has already decided that the
 * reader may see them.
 */
export async function readSpritesInOrder(ids: string[], reader: Reader) {
  const rows = await selectSprites(reader, sql<null>`null`).where(
    inArray(sprite.id, ids),
  );
  const items = new Map(rows.map((row) => [row.id, toSpriteItem(row)]));

  // One deleted since the search ran is simply not there.
  return ids.flatMap((id) => items.get(id) ?? []);
}

/**
 * How many sprites that feed holds — the first thing the line above it says.
 *
 * A read of its own rather than a field riding along with the page. `list` is
 * paginated and its pages are cached one by one, so a total carried on each of
 * them would be counted again for every screen the reader scrolls past, and
 * would go stale on whichever pages they do not scroll back to. Asked once per
 * feed instead, and cached under the two filters that decide it.
 *
 * Published only — and, unlike it once was, not the same number for everyone.
 * It used to take no reader at all, on the grounds that how long the feed is
 * is a fact about the page rather than about whoever is on it. Moderation ends
 * that: a moderator's grid holds the banned rows too, and the sentence directly
 * above it has to count what is under it or the reader can see the number is
 * wrong. So this takes the reader for one purpose, and reads nothing else off
 * them — no `likedByMe`, no drafts.
 */
export async function countSprites(
  input: CountSpritesInput & { reader: Reader },
) {
  const [row] = await db
    .select({ total: count() })
    .from(sprite)
    // Joined for one column. Every other read here needs `user` for the byline;
    // this one needs it only to know whether the author is banned, which is
    // half of what makes a sprite readable. Left, like the feed's own, and it
    // has to be: this number is printed above the grid `querySprites` fills,
    // so a join that dropped the authorless rows would count fewer sprites
    // than the reader can see.
    .leftJoin(user, eq(sprite.authorId, user.id))
    .where(
      and(
        readerFilters(input),
        eq(sprite.status, SPRITE_PUBLISHED),
        readableSprites(input.reader),
      ),
    );

  // An aggregate over no rows is still one row of zero; the fallback is for the
  // type, which has no way to know that.
  return { total: row?.total ?? 0 };
}

/**
 * One author's sprites — their profile's first tab, and « my sprites » before
 * that page replaced it.
 *
 * The two are one query because the only thing that separates them is who is
 * reading: an author sees their own drafts, a visitor sees what was published.
 * Stated as `viewerId === authorId` rather than as a flag the caller passes,
 * so there is no way to ask for a stranger's drafts by getting an argument
 * wrong. And no status to narrow by either, for the same reason: the tab is
 * everything its author has, and a filter here would be a second rule about
 * drafts sitting next to the one that decides.
 */
export function listSpritesByAuthor(
  input: ListSpritesInput & {
    authorId: string;
    reader: Reader;
    t: TranslateFn;
  },
) {
  return querySprites({
    ...input,
    includeDrafts: input.reader.id === input.authorId,
  });
}

/**
 * The sprites one reader has liked — a profile's second tab.
 *
 * Published only, whoever is reading and whoever they are reading about: a like
 * cannot land on a draft in the first place, and an author cannot unpublish, so
 * the filter is a restatement rather than a rule. What it does guard is the
 * shape of the row — nothing here should start answering differently the day
 * unpublishing exists.
 */
export function listLikedSprites(
  input: ListSpritesInput & {
    likedByUserId: string;
    reader: Reader;
    t: TranslateFn;
  },
) {
  return querySprites({ ...input, includeDrafts: false });
}

/**
 * Whether the caller may read this sprite at all — the predicate `getSpriteBySlug`
 * carries in its WHERE clause, asked on its own.
 *
 * The two lists below open from the fiche and are reached by id rather than by
 * address, so neither goes through that query: without this they would answer
 * for a draft, and « zero likes » on an id is still the answer that the id
 * names something. Same `NOT_FOUND` as an unclaimed address, for the same
 * reason it is spelled out there.
 */
async function assertSpriteReadable({
  id,
  reader,
  t,
}: {
  id: string;
  reader: Reader;
  t: TranslateFn;
}) {
  const [row] = await db
    .select({ one: sql`1` })
    .from(sprite)
    // For `user.banned_at` alone, as `countSprites` joins it: a sprite whose
    // author has been closed is not readable, and neither of the two lists
    // hanging off this gate may open on one. Left for the same reason — an
    // authorless drawing has its likes and its forks like any other.
    .leftJoin(user, eq(sprite.authorId, user.id))
    .where(
      and(
        eq(sprite.id, id),
        or(
          eq(sprite.status, SPRITE_PUBLISHED),
          reader.id ? eq(sprite.authorId, reader.id) : undefined,
        ),
        // Outside the `or`, deliberately: a draft is its author's to read and a
        // banned sprite is not. The two states answer different questions, and
        // folding this into the branch above would hand an author back what a
        // moderator has just taken away.
        readableSprites(reader),
      ),
    )
    .limit(1);

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.sprite.notFound'),
    });
  }
}

/**
 * What was drawn out of one sprite — the list behind the fork count.
 *
 * The feed's own query, narrowed to one parent: a fork is a sprite like any
 * other, so it is read through the same columns, ordered the newest first like
 * the gallery's default, and paginated by the same keyset. Drafts are out of it
 * for the reason `forkCount` gives — the number and the list have to agree.
 */
export async function listSpriteForks({
  id,
  limit,
  cursor,
  reader,
  t,
}: SpriteForksInput & { reader: Reader; t: TranslateFn }) {
  await assertSpriteReadable({ id, reader, t });

  return querySprites({
    forkedFromId: id,
    sort: DEFAULT_SPRITE_SORT,
    limit,
    cursor,
    reader,
    includeDrafts: false,
    t,
  });
}

/**
 * When a reader liked the sprite, and the id that closes the key.
 *
 * The two columns of `spriteLike` the list below is ordered by, read the way the
 * feed's own key is — most significant first, both DESC. The date alone would
 * not do: two readers can like within the same millisecond, and a key that ties
 * lets a page cut through the middle of the tie and lose a row.
 */
const likedAtField: CursorField<LikerRow> = {
  column: spriteLike.createdAt,
  encode: (row) => row.likedAt.toISOString(),
  decode: (raw) => {
    const parsed = new Date(raw);

    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  },
};

const likerIdField: CursorField<LikerRow> = {
  column: spriteLike.userId,
  encode: (row) => row.id,
  // Not `spriteId`, which validates a uuid: this is a reader's id, and Better
  // Auth mints those in its own alphabet. Non-empty is the whole rule — the
  // comparison it feeds is against a column, and a value naming nobody matches
  // nobody.
  decode: (raw) => (raw === '' ? undefined : raw),
};

type LikerRow = { id: string; name: string; likedAt: Date };

/**
 * Who liked one sprite, most recent first.
 *
 * Public, like the address it opens from: the gallery is readable signed out and
 * so is what it has been given. What travels is what a byline already shows
 * anywhere else — the display name, the handle its page lives at, and the
 * drawing they wear. Never the email: a count is not a way to enumerate
 * addresses.
 */
export async function listSpriteLikers({
  id,
  limit,
  cursor,
  reader,
  t,
}: SpriteLikersInput & { reader: Reader; t: TranslateFn }) {
  await assertSpriteReadable({ id, reader, t });

  const fields = [likedAtField, likerIdField];
  const after = cursor
    ? afterCursor(
        fields,
        decodeCursor(cursor, fields, t('error.sprite.malformedCursor')),
      )
    : undefined;

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      // The same three columns every byline in this file reads, joined the same
      // way: `userProfile` for the address, `avatarSprite` for the drawing they
      // picked. Both left, because an account may have no profile row — the
      // list then renders a name that is not a link, exactly as `toSpriteItem`
      // says a byline does.
      handle: userProfile.handle,
      avatarSeed: userProfile.avatarSeed,
      avatarPixels: avatarSprite.pixels,
      likedAt: spriteLike.createdAt,
    })
    .from(spriteLike)
    .innerJoin(user, eq(spriteLike.userId, user.id))
    .leftJoin(userProfile, eq(spriteLike.userId, userProfile.userId))
    .leftJoin(
      avatarSprite,
      and(
        eq(userProfile.avatarSpriteId, avatarSprite.id),
        aliasReadable(avatarSprite.bannedAt, reader),
      ),
    )
    .where(
      and(
        eq(spriteLike.spriteId, id),
        // A closed account is out of the list, like everything else it owns.
        // The `user` join above is what makes that one clause rather than a
        // second query — `readableUsers` reads the very row the name comes off.
        readableUsers(reader),
        after,
      ),
    )
    .orderBy(desc(spriteLike.createdAt), desc(spriteLike.userId))
    // One row past the page, as everywhere here: its presence is the answer to
    // « is there more ».
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page.at(-1);

  return {
    items: page.map((row) => ({
      id: row.id,
      name: row.name,
      handle: row.handle,
      avatar: toProfileAvatar({
        avatarPixels: row.avatarPixels,
        avatarSeed: row.avatarSeed,
      }),
      // Serialised here for the reason `toSpriteItem` gives: without a
      // transformer the client receives a string either way.
      likedAt: row.likedAt.toISOString(),
    })),
    nextCursor: hasMore && last ? encodeCursor(last, fields) : null,
  };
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
  reader,
  t,
}: {
  slug: string;
  reader: Reader;
  t: TranslateFn;
}) {
  const [row] = await db
    // The fork count is this read's alone, and not part of `spriteColumns`: it
    // is a subquery per row, and the feed renders twenty rows a page without
    // showing the number on any of them. What the sprite was itself drawn out
    // of is here for the same reason, and is the other half of the same fact.
    .select({
      ...spriteColumns(reader),
      forkCount: forkCount(reader),
      parentSlug: forkParent.slug,
      parentTitle: forkParent.title,
    })
    .from(sprite)
    // The three joins `spriteColumns` describes, left for the reasons it gives.
    .leftJoin(user, eq(sprite.authorId, user.id))
    .leftJoin(userProfile, eq(sprite.authorId, userProfile.userId))
    .leftJoin(
      avatarSprite,
      and(
        eq(userProfile.avatarSpriteId, avatarSprite.id),
        aliasReadable(avatarSprite.bannedAt, reader),
      ),
    )
    .leftJoin(
      forkParent,
      and(
        eq(sprite.forkedFromId, forkParent.id),
        // Banned as well as unpublished: a link up the parentage to a drawing
        // that has been taken out of the world leads to the same 404 a draft
        // would. The parentage itself is not erased — unbanning gives the line
        // back.
        aliasReadable(forkParent.bannedAt, reader),
        // Published alone, for the reason `forkCount` gives the other way
        // round: a link nobody but one author can open is worse than no link.
        // `resolveForkParent` refuses to record a draft in the first place, so
        // this is the backstop rather than the rule — and the one that would
        // hold the day a sprite could be taken back out of the world.
        eq(forkParent.status, SPRITE_PUBLISHED),
      ),
    )
    .where(
      and(
        eq(sprite.slug, slug),
        // `or` drops an `undefined` branch, so a visitor with no session reads
        // exactly « published only » rather than a condition with a hole in it.
        or(
          eq(sprite.status, SPRITE_PUBLISHED),
          reader.id ? eq(sprite.authorId, reader.id) : undefined,
        ),
        // Outside the `or`, for the reason `assertSpriteReadable` gives: a
        // draft is its author's, a banned sprite is nobody's but a moderator's.
        readableSprites(reader),
      ),
    )
    .limit(1);

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.sprite.notFound'),
    });
  }

  return {
    ...toSpriteItem(row),
    forkCount: row.forkCount,
    forkedFrom: toForkParent({ slug: row.parentSlug, title: row.parentTitle }),
  };
}

/**
 * One sprite as its own page reads it: everything a card holds, plus what only
 * this screen shows — how many drawings were made out of it, and the one it was
 * made out of itself.
 */
export type SpriteDetail = Awaited<ReturnType<typeof getSpriteBySlug>>;

/**
 * « This sprite, and it is still mine to act on » — the predicate every write
 * in this file is scoped by.
 *
 * Ownership and the ban together, because a banned sprite is not its author's
 * any more in the only sense that matters here: they cannot see it, so every
 * gesture they could aim at it is one they could only have aimed blind. Each
 * caller already answers a missing row with `NOT_FOUND`, so the ban needs no
 * message and no branch of its own — and telling an author that the drawing is
 * there but is no longer theirs to touch would be telling them about a decision
 * the site has chosen not to announce.
 *
 * Deletion is scoped by it too. It is the one that could go either way — a
 * drawing is its author's work — and it is closed for the same reason the ban
 * is a column and not a status: `sprite_pixels_unique` holds the drawing only
 * while the row is there, so an author free to delete a banned sprite is an
 * author free to redraw it.
 *
 * The author's *own* ban is deliberately not checked. A banned account has no
 * session — `@repo/auth` refuses to make one and the ban deletes the rest — so
 * the only window in which one reaches here is the five minutes of
 * `session.cookieCache`, and everything it could write in that window is
 * already invisible to everyone by the read rule above. A join per owner
 * mutation to close five minutes of writing into the void is not worth it.
 */
function ownSprite(id: string, userId: string) {
  return and(
    eq(sprite.id, id),
    eq(sprite.authorId, userId),
    isNull(sprite.bannedAt),
  );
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
    .where(ownSprite(id, userId))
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
 * The address a title gets.
 *
 * Exported for the tests, which is also the honest description of it: the rule
 * is worth pinning down, and nothing else calls it.
 *
 * `fold` itself moved to `@repo/contract/slug` the day a display name started
 * becoming a handle the same way — `@repo/auth` is below this package and could
 * not have read it here, and two implementations of one alphabet is exactly the
 * drift a shared address format cannot survive.
 */
export function slugify(title: string): string {
  // A title of nothing but emoji, or of a script `fold` strips entirely, reduces
  // to the empty string — which is not an address. The suffixing in `claimSlug`
  // turns the second such title into `sprite-2`.
  return fold(title, SLUG_MAX_LENGTH) || FALLBACK_SLUG;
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
 * No `exceptId` to spare the row from matching itself: the two callers are the
 * ones that put a drawing into the world, and neither has a published row of its
 * own to collide with yet. Editing needs none either, a published drawing being
 * final — see `updateSprite`.
 */
async function assertPixelsFree(
  tx: Transaction,
  { pixels, t }: { pixels: string; t: TranslateFn },
) {
  const [taken] = await tx
    .select({ id: sprite.id })
    .from(sprite)
    .where(and(eq(sprite.pixels, pixels), eq(sprite.status, SPRITE_PUBLISHED)))
    .limit(1);

  if (taken) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: t('error.sprite.duplicatePixels'),
    });
  }
}

/**
 * The id a new sprite claims to have been drawn out of, checked against what is
 * actually out there — `null` when it names nothing published.
 *
 * Inside the caller's transaction, so the parent cannot be deleted between this
 * read and the insert that references it: the foreign key would then fail on a
 * statement the author has no way to understand.
 */
async function resolveForkParent(tx: Transaction, id: string) {
  // The author comes back with the id because the fork notification is addressed
  // to them, and this read already holds the row it would otherwise be looked up
  // from a second time. Null on an inherited drawing, which is a parent like any
  // other and simply has nobody to tell — see the call sites.
  const [parent] = await tx
    .select({ id: sprite.id, authorId: sprite.authorId })
    .from(sprite)
    // The author's own ban is joined for rather than assumed: « start from this
    // drawing » must not record a parentage into content that has been taken
    // out of the world, and closing an account takes everything in it. A ban is
    // not a deletion, so the lineage of forks made *before* it stands — this
    // only refuses new ones.
    //
    // Left, so that an authorless drawing can still be started from: the ban
    // clause below reads `null is null` on it, which is the right answer — a
    // drawing nobody owns cannot be hidden by an account being closed, only by
    // its own `banned_at`.
    .leftJoin(user, eq(sprite.authorId, user.id))
    .where(
      and(
        eq(sprite.id, id),
        eq(sprite.status, SPRITE_PUBLISHED),
        isNull(sprite.bannedAt),
        isNull(user.bannedAt),
      ),
    )
    .limit(1);

  return parent ?? null;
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
  // Pulled out of the payload: what goes on the row is an id this transaction
  // has checked, and the rest of `input` is columns of this table.
  const { forkedFrom, ...values } = input;

  const { row, pending } = await db.transaction(async (tx) => {
    // A draft claims no drawing, so it is not held to one being free — the
    // check comes back when the sprite is published, in `publishSprite`, the
    // one other place that runs this scan.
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

    const parent = forkedFrom ? await resolveForkParent(tx, forkedFrom) : null;

    const [row] = await tx
      .insert(sprite)
      .values({
        ...values,
        slug,
        searchKey: searchKey(input.title),
        authorId,
        // The drawing this one was started from, kept only if it is still one
        // the author could have started from. Dropped rather than refused when
        // it is not: the original may have been deleted or set back out of
        // reach between the editor opening and the sprite being sent, and none
        // of that is the author's doing — losing the parentage costs them a
        // line under someone else's fiche, losing the drawing would cost them
        // their work. Which is also what `on delete set null` does to a fork
        // whose original goes away later.
        forkedFromId: parent?.id ?? null,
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

    // A draft fork tells nobody. `forkCount()` counts published forks alone, so
    // the line it would put under the parent's fiche leads to a page only its
    // own author can open — and the moment it stops being a draft is
    // `publishSprite`, which raises this same notification then.
    // `parent.authorId` and not just `parent`: an inherited drawing may be
    // forked like any other, and there is simply nobody to address the
    // notification to. The parentage is still recorded — the line under the
    // fiche and the fork count both come off `forked_from_id`, not off this.
    const pending =
      parent?.authorId && input.status === SPRITE_PUBLISHED
        ? await notifyFork(tx, {
            recipientId: parent.authorId,
            actorId: authorId,
            spriteId: parent.id,
            forkId: row.id,
          })
        : null;

    return { row, pending };
  });

  // After the commit, never inside it — see `setSpriteLike`.
  if (pending) notificationBus.emit(pending.recipientId, pending.event);

  return row;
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
  const { id, pixels, ...values } = input;

  // A transaction for the same reason `createSprite` is one: the status has to
  // be read and acted on without a second writer slipping in between — a publish
  // landing between the two would let a drawing through after it went out.
  return db.transaction(async (tx) => {
    // Ownership before the drawing, and both before the write: an id that is
    // not the caller's is a 404 whatever else is wrong with the payload, and a
    // stranger is told nothing about the sprite they cannot edit.
    const [owned] = await tx
      .select({ status: sprite.status })
      .from(sprite)
      .where(ownSprite(id, userId))
      .limit(1);

    if (!owned) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: t('error.sprite.notFound'),
      });
    }

    // Where the drawing stops being the author's to change. A sprite that is out
    // there has been seen under those pixels, holds them against every other
    // sprite in the gallery, and released them under a licence nothing takes
    // back — so an edit past that point is a retitling and a reclassing, and
    // nothing else.
    //
    // Refused rather than dropped: the field is optional exactly so that the
    // browser can leave it out, and a client that sends it anyway is working
    // from a sprite it thinks is still a draft. Told so, it can say why the save
    // did not take; silently ignored, it would report a drawing saved that was
    // never written.
    if (owned.status === SPRITE_PUBLISHED && pixels !== undefined) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: t('error.sprite.finalPixels'),
      });
    }

    // Which is what leaves a redrawn draft unchecked against the uniqueness of
    // drawings: the rows `sprite_pixels_unique` holds are published ones, and
    // the only edit that can still reach a drawing is an edit of a sprite that
    // is not among them. The scan comes back when the draft goes out, in
    // `publishSprite`.
    //
    // The slug is not among `values` and is not recomputed here: it is the
    // sprite's address, and re-deriving it from a corrected title would break
    // every link already shared. Retitling is free; the address is not. The
    // search key is the opposite case: it is what the title is found by, so it
    // follows the title wherever the author takes it.
    //
    // The ownership predicate stays in the WHERE clause even though the SELECT
    // above already settled it: it costs nothing, and it is what a reader of
    // this statement alone learns the rule from.
    const [row] = await tx
      .update(sprite)
      .set({
        ...values,
        searchKey: searchKey(values.title),
        ...(pixels !== undefined && { pixels }),
      })
      .where(ownSprite(id, userId))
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
 * Sends a draft out into the world — the gesture « my sprites » offers on a row.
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
  const { row, pending } = await db.transaction(async (tx) => {
    // Ownership first, as everywhere: an id that is not the caller's is a 404
    // whatever they meant to do with it. It brings the drawing back, which is
    // what the check below needs and what the input does not carry.
    const [owned] = await tx
      .select({
        pixels: sprite.pixels,
        status: sprite.status,
        // What this sprite was drawn out of, if anything. A fork saved as a
        // draft told nobody at the time; this write is the moment it becomes a
        // drawing its parent's author can actually open.
        forkedFromId: sprite.forkedFromId,
      })
      .from(sprite)
      .where(ownSprite(id, userId))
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
      return { row: { id, status: SPRITE_PUBLISHED }, pending: null };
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
        // enters it. « Recent » is the feed's default order and this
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
      .where(ownSprite(id, userId))
      .returning({ id: sprite.id, status: sprite.status });

    if (!row) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'The publish update returned no row.',
      });
    }

    // The other half of the rule `createSprite` states: a fork announces itself
    // when it enters the world, which is here for one that was set aside first.
    // The early return above is the guard against a retried publish, and the
    // unique index on `fork_id` is its backstop.
    //
    // Re-resolved rather than trusted: the parent may have been deleted or
    // pulled back while the draft sat, in which case there is nobody to tell.
    const parent = owned.forkedFromId
      ? await resolveForkParent(tx, owned.forkedFromId)
      : null;

    // `parent.authorId` rather than `parent`, for the reason `createSprite`
    // gives: a fork of an inherited drawing announces itself to nobody.
    const pending = parent?.authorId
      ? await notifyFork(tx, {
          recipientId: parent.authorId,
          actorId: userId,
          spriteId: parent.id,
          forkId: id,
        })
      : null;

    // `updatedAt` is left to its `$onUpdate`, unlike in `setSpriteLike`: this is
    // the author acting on their own sprite, which is what that column records.
    return { row, pending };
  });

  // After the commit, never inside it — see `setSpriteLike`.
  if (pending) notificationBus.emit(pending.recipientId, pending.event);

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
  const { result, pending } = await db.transaction(async (tx) => {
    // Also what turns a stale id into a 404 rather than a foreign-key error.
    // The author comes back with it because the notification below is addressed
    // to them, and this is the read that already has the row.
    const [target] = await tx
      .select({
        likeCount: sprite.likeCount,
        status: sprite.status,
        authorId: sprite.authorId,
        bannedAt: sprite.bannedAt,
        authorBannedAt: user.bannedAt,
      })
      .from(sprite)
      // For the author's ban alone — the row itself is already here. Left, so
      // that an inherited drawing can be liked: `authorBannedAt` reads null on
      // one, which the guard below takes as « not banned », and that is the
      // whole of what this join is asked.
      .leftJoin(user, eq(sprite.authorId, user.id))
      .where(eq(sprite.id, spriteId))
      .limit(1);

    // A draft is not there to be voted on, in either direction — and its author
    // sees it in a list that renders the same card as the feed, so this is a
    // reachable request rather than a theoretical one. Ranking a sprite before
    // publishing it is exactly what the counter must not allow, and a draft
    // holds no vote to withdraw: it has never been anywhere anyone could vote.
    //
    // A banned sprite is refused on the same line and answers the same 404. Not
    // lifted for a moderator: they are shown the drawing to judge it, and a vote
    // is not a judgement — a like landing on a banned sprite would move
    // `like_count`, which is the feed's ranking, for a row nobody else can see.
    if (
      !target ||
      target.status !== SPRITE_PUBLISHED ||
      target.bannedAt ||
      target.authorBannedAt
    ) {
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
      return {
        result: { id: spriteId, likeCount: target.likeCount, likedByMe: liked },
        pending: null,
      };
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

    // Only on the way up, and only ever once per reader and sprite — the partial
    // unique index in `@repo/db` is what says so, which is also why unliking
    // erases nothing and re-liking is silent. Written here rather than emitted:
    // a rollback further up would otherwise have announced a row that does not
    // exist, and an SSE frame cannot be taken back.
    // Only when there is somebody to tell. A like on an inherited drawing still
    // counts — `like_count` moved a few lines up, and the feed ranks the row by
    // it — it simply reaches no bell.
    const pending =
      liked && target.authorId
        ? await notifyLike(tx, {
            recipientId: target.authorId,
            actorId: userId,
            spriteId,
          })
        : null;

    return {
      result: { id: spriteId, likeCount: counted.likeCount, likedByMe: liked },
      pending,
    };
  });

  // Outside the transaction, and only once it has resolved — which, given the
  // queue `@repo/db` puts around `transaction`, is also once it has committed.
  if (pending) notificationBus.emit(pending.recipientId, pending.event);

  return result;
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

/**
 * « This one is mine » — the one way a drawing gains an author after the fact.
 *
 * Only the sprites this gallery inherited from the version before it have none,
 * so this is the whole of what it is for: they were carried in with `author_id`
 * null by a one-off script, and nothing in this app produces such a row any
 * more. It is not a transfer — an authored sprite is refused here, and there is
 * no procedure that moves one from somebody to somebody else.
 *
 * **Nothing checks the claim, and nothing can.** The old gallery was drawn
 * under a single shared account and kept no record of who was at the keyboard,
 * so what is being asked for is somebody's word — which is why the dialog above
 * it asks in those words rather than naming an act. What the app can do is make
 * the claim cost something to make: it is signed in, it is not a guest (see
 * `accountProcedure`), and it is one-way.
 *
 * `is null` sits in the WHERE rather than in a read before it, and that is the
 * whole race guard: two readers claiming the same drawing at once are two
 * UPDATEs against one row, and the second matches nothing. SQLite admits one
 * writer, so the loser is answered `NOT_FOUND` — the same answer a claim on an
 * authored sprite gets, which is the honest one either way: what they asked for
 * is not there.
 *
 * The other two clauses are the same rule every read applies. A banned drawing
 * is nobody's to take — a moderator reads it to judge it, and claiming is not
 * judging — and a draft cannot be inherited in the first place, the import
 * having carried nothing but published rows.
 */
export async function claimSprite({
  id,
  userId,
  t,
}: {
  id: string;
  userId: string;
  t: TranslateFn;
}) {
  const [row] = await db
    .update(sprite)
    .set({
      authorId: userId,
      // `updated_at` is left to its `$onUpdate`, unlike in `setSpriteLike`:
      // that one pins it because a like is somebody else's vote on a drawing
      // that has not changed, and this is the row itself gaining the one thing
      // it was missing.
    })
    .where(
      and(
        eq(sprite.id, id),
        isNull(sprite.authorId),
        isNull(sprite.bannedAt),
        eq(sprite.status, SPRITE_PUBLISHED),
      ),
    )
    .returning({ id: sprite.id, slug: sprite.slug });

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.sprite.notFound'),
    });
  }

  return row;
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
    .where(ownSprite(id, userId))
    .returning({ id: sprite.id });

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.sprite.notFound'),
    });
  }

  return row;
}
