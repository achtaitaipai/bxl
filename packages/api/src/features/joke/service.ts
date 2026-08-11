import { db } from '@repo/db';
import { joke, jokeLike, user } from '@repo/db/schema';
// The request's translator, handed down from the router: these messages are
// shown as-is by the client, so they belong in the shared wording like any
// other string — but in the locale *this* request asked for.
import type { TranslateFn } from '@repo/i18n';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, exists, lt, or, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { jokeId } from '@repo/contract/joke';
import { cursorLikeCount } from '#features/joke/schema';
import type {
  CreateJokeInput,
  ListJokesInput,
  UpdateJokeInput,
} from '@repo/contract/joke';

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
    !jokeId.safeParse(id).success
  ) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: t('error.joke.malformedCursor'),
    });
  }

  return { likeCount: likeCount.data, createdAt, id };
}

/**
 * Whether the reader has liked the joke of the row being selected.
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
      .from(jokeLike)
      .where(and(eq(jokeLike.jokeId, joke.id), eq(jokeLike.userId, viewerId))),
  ).mapWith(Boolean);
}

/**
 * Keyset pagination over `(like_count, created_at, id) DESC`. Unlike an offset,
 * it stays correct when rows are inserted while the reader is scrolling: the
 * page after the cursor is always the page after the *row*, never a shifted
 * window.
 *
 * A like landing mid-scroll can still move a joke across the cursor, so the
 * reader may see it twice or not at all — the price of a ranking that changes
 * under the reader, and the reason the client never re-sorts on a like.
 */
async function queryJokes({
  category,
  limit,
  cursor,
  authorId,
  viewerId,
  t,
}: ListJokesInput & {
  authorId?: string;
  viewerId?: string;
  t: TranslateFn;
}) {
  const after = cursor ? decodeCursor(cursor, t) : undefined;

  const rows = await db
    .select({
      id: joke.id,
      title: joke.title,
      content: joke.content,
      category: joke.category,
      likeCount: joke.likeCount,
      createdAt: joke.createdAt,
      authorId: joke.authorId,
      // Only the display name: the public feed must never carry the email.
      authorName: user.name,
      likedByMe: likedBy(viewerId),
    })
    .from(joke)
    .innerJoin(user, eq(joke.authorId, user.id))
    .where(
      and(
        category ? eq(joke.category, category) : undefined,
        authorId ? eq(joke.authorId, authorId) : undefined,
        after
          ? or(
              lt(joke.likeCount, after.likeCount),
              and(
                eq(joke.likeCount, after.likeCount),
                lt(joke.createdAt, after.createdAt),
              ),
              and(
                eq(joke.likeCount, after.likeCount),
                eq(joke.createdAt, after.createdAt),
                lt(joke.id, after.id),
              ),
            )
          : undefined,
      ),
    )
    .orderBy(desc(joke.likeCount), desc(joke.createdAt), desc(joke.id))
    // One row past the page: its presence is what tells us there is a next one.
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page.at(-1);

  return {
    items: page.map((row) => ({
      id: row.id,
      title: row.title,
      content: row.content,
      category: row.category,
      likeCount: row.likeCount,
      likedByMe: row.likedByMe,
      // Serialised here rather than left as a `Date`: without a transformer the
      // client receives a string either way, so the type may as well say so.
      createdAt: row.createdAt.toISOString(),
      author: { id: row.authorId, name: row.authorName },
    })),
    nextCursor: hasMore && last ? encodeCursor(last) : null,
  };
}

export function listJokes(
  input: ListJokesInput & { viewerId?: string; t: TranslateFn },
) {
  return queryJokes(input);
}

export function listJokesByAuthor(
  input: ListJokesInput & { authorId: string; t: TranslateFn },
) {
  // The author is the reader here, so the two ids are the same one.
  return queryJokes({ ...input, viewerId: input.authorId });
}

export type JokeListItem = Awaited<
  ReturnType<typeof listJokes>
>['items'][number];

/** The edit form's loader: scoped to the owner, so a foreign id reads as 404. */
export async function getOwnedJoke({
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
      id: joke.id,
      title: joke.title,
      content: joke.content,
      category: joke.category,
    })
    .from(joke)
    .where(and(eq(joke.id, id), eq(joke.authorId, userId)))
    .limit(1);

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.joke.notFound'),
    });
  }

  return row;
}

export async function createJoke({
  input,
  authorId,
}: {
  input: CreateJokeInput;
  authorId: string;
}) {
  const [row] = await db
    .insert(joke)
    .values({ ...input, authorId })
    .returning({ id: joke.id });

  if (!row) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'The insert returned no row.',
    });
  }

  return row;
}

export async function updateJoke({
  input,
  userId,
  t,
}: {
  input: UpdateJokeInput;
  userId: string;
  t: TranslateFn;
}) {
  const { id, ...values } = input;

  // Ownership lives in the WHERE clause rather than in a preceding SELECT: one
  // statement, and no window between the check and the write.
  const [row] = await db
    .update(joke)
    .set(values)
    .where(and(eq(joke.id, id), eq(joke.authorId, userId)))
    .returning({ id: joke.id });

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.joke.notFound'),
    });
  }

  return row;
}

/**
 * Adds or removes one reader's like, and moves `joke.likeCount` with it.
 *
 * Both halves run in one transaction, because the counter is a cache of the
 * `jokeLike` rows and the feed's ordering reads it: a write that landed in only
 * one of the two would rank the joke wrong until someone noticed.
 */
async function setJokeLike({
  jokeId,
  userId,
  liked,
  t,
}: {
  jokeId: string;
  userId: string;
  liked: boolean;
  t: TranslateFn;
}) {
  return db.transaction(async (tx) => {
    // Also what turns a stale id into a 404 rather than a foreign-key error.
    const [target] = await tx
      .select({ likeCount: joke.likeCount })
      .from(joke)
      .where(eq(joke.id, jokeId))
      .limit(1);

    if (!target) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: t('error.joke.notFound'),
      });
    }

    const touched = liked
      ? await tx
          .insert(jokeLike)
          .values({ jokeId, userId })
          .onConflictDoNothing()
          .returning({ jokeId: jokeLike.jokeId })
      : await tx
          .delete(jokeLike)
          .where(and(eq(jokeLike.jokeId, jokeId), eq(jokeLike.userId, userId)))
          .returning({ jokeId: jokeLike.jokeId });

    // A double click, or a request the client retried, changes nothing here —
    // and must not drift the counter away from the rows it counts.
    if (touched.length === 0) {
      return { id: jokeId, likeCount: target.likeCount, likedByMe: liked };
    }

    const [counted] = await tx
      .update(joke)
      .set({
        // Read-modify-write in SQL rather than in JS. SQLite admits one writer
        // at a time and this transaction holds that lock from its first write,
        // so two simultaneous likes are serialised into two increments rather
        // than racing over a value read in the application.
        likeCount: sql`${joke.likeCount} + ${liked ? 1 : -1}`,
        // A like is not an edit. Restating the column defeats the `$onUpdate`
        // on it, which would otherwise fire on any update of the row.
        updatedAt: sql`${joke.updatedAt}`,
      })
      .where(eq(joke.id, jokeId))
      .returning({ likeCount: joke.likeCount });

    if (!counted) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'The like counter update returned no row.',
      });
    }

    return { id: jokeId, likeCount: counted.likeCount, likedByMe: liked };
  });
}

export function likeJoke({
  jokeId,
  userId,
  t,
}: {
  jokeId: string;
  userId: string;
  t: TranslateFn;
}) {
  return setJokeLike({ jokeId, userId, liked: true, t });
}

export function unlikeJoke({
  jokeId,
  userId,
  t,
}: {
  jokeId: string;
  userId: string;
  t: TranslateFn;
}) {
  return setJokeLike({ jokeId, userId, liked: false, t });
}

export async function deleteJoke({
  id,
  userId,
  t,
}: {
  id: string;
  userId: string;
  t: TranslateFn;
}) {
  const [row] = await db
    .delete(joke)
    .where(and(eq(joke.id, id), eq(joke.authorId, userId)))
    .returning({ id: joke.id });

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.joke.notFound'),
    });
  }

  return row;
}
