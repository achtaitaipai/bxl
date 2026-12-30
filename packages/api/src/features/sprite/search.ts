import { db } from '@repo/db';
import { sprite, titleTag, user } from '@repo/db/schema';
import type { TranslateFn } from '@repo/i18n';
import {
  SPRITE_PUBLISHED,
  searchKey,
  spriteId,
  type SearchSpritesInput,
} from '@repo/contract/sprite';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';

import { loadVectors } from '#features/sprite/embedding';
import { listSpritesAmong, readSpritesInOrder } from '#features/sprite/service';
import { readableSprites, type Reader } from '#features/sprite/visibility';
import { understandQuery, type Understood } from '#lib/search-client';

/**
 * How far above its own average a drawing has to land to count as similar, on
 * the scale `apps/search` calibrates. Low on purpose, tried on the real gallery:
 * what is in excess comes last, where what is missing cannot be guessed at.
 */
const SIMILAR_MIN_SCORE = 1.5;
/** …and how many of those a search shows, past which they stop being answers. */
const SIMILAR_MAX = 60;

/**
 * What one of its tags being the query adds to a drawing's score. Enough to pass
 * what only looks a little like it, and not what looks a lot like it: a tag is a
 * guess made from the title, by someone who has not seen the drawing.
 */
const TAG_BONUS = 3;

/** Queries already understood. A search is retyped, shared, and paginated. */
const REMEMBERED_MAX = 500;
/** Not for ever: a correction depends on the titles the gallery holds. */
const REMEMBERED_MS = 10 * 60_000;

const remembered = new Map<string, { at: number; understood: Understood }>();

async function understand(input: {
  q: string;
  exact: boolean;
  titleWords: string[];
  reader: Reader;
}): Promise<Understood | null> {
  const { q, exact, titleWords, reader } = input;
  // A moderator's titles include the banned ones, and a correction must not
  // carry a word of those over to everyone else.
  const key = JSON.stringify([q, exact, reader.isModerator]);
  const known = remembered.get(key);
  if (known && Date.now() - known.at < REMEMBERED_MS) return known.understood;

  const understood = await understandQuery({ q, exact, titleWords });
  if (understood) {
    remembered.delete(key);
    remembered.set(key, { at: Date.now(), understood });
    // A Map walks in insertion order, so the first key is the oldest.
    const [oldest] = remembered.keys();
    if (remembered.size > REMEMBERED_MAX && oldest) remembered.delete(oldest);
  }

  return understood;
}

/** « cats » and « cat », « bateaux » and « bateau »: one word for a search. */
const singular = (key: string) =>
  key
    .split('-')
    .map((word) => (word.length > 3 ? word.replace(/[sx]$/, '') : word))
    .join('-');

/**
 * How a title holds the query: as all it says, as whole words, as the start of one, somewhere
 * inside, or not at all. Both arrive folded by `searchKey`.
 */
function titleMatch(title: string, query: string) {
  if (!query) return null;
  if (singular(title) === singular(query)) return 'exact';
  if (`-${singular(title)}-`.includes(`-${singular(query)}-`)) return 'whole';
  if (`-${title}`.includes(`-${query}`)) return 'start';
  return title.includes(query) ? 'inside' : null;
}

/** Whether one of the tags holds the query, as whole words. */
const isTagged = (tags: string[], query: string) =>
  tags.some((tag) => ['exact', 'whole'].includes(titleMatch(tag, query) ?? ''));

type Candidate = { id: string; key: string; tags: string[] };

/**
 * Which sprites answer, best first: the ones whose title *is* the query, then
 * everything that looks or sounds like it. A title that merely contains the query
 * is always among those, at the place its score gives it — « Grandma would love »
 * answers « love », but not before a heart does. So is one tagged with it, further
 * up: « Megot » answers « cigarette ».
 *
 * A title only half holding the query — « Château » for « chat » — is a guess,
 * and what it is worth depends on the query. When its words are real ones it goes
 * last, the reader having most likely meant what they wrote. When they are not,
 * it is a word being typed or a name, and it is the best answer there is.
 */
function rank(
  candidates: Candidate[],
  query: string,
  understood: Understood | null,
  vectors: Awaited<ReturnType<typeof loadVectors>>,
): string[] {
  const score = ({ id }: Candidate) => {
    const stored = vectors.get(id);
    if (!understood || stored?.model !== understood.model) return -Infinity;

    let sum = -stored.bias;
    for (let index = 0; index < stored.vector.length; index += 1) {
      sum += (stored.vector[index] ?? 0) * (understood.vector[index] ?? 0);
    }
    return sum;
  };

  const scored = candidates
    .map((candidate) => {
      const tagged = isTagged(candidate.tags, query);
      return {
        id: candidate.id,
        score: score(candidate) + (tagged ? TAG_BONUS : 0),
        title: titleMatch(candidate.key, query),
        tagged,
      };
    })
    // Stable, so that with nothing to score by the newest stay first. Compared
    // rather than subtracted: two infinities have no difference.
    .sort((a, b) => (a.score === b.score ? 0 : a.score < b.score ? 1 : -1));

  const same = scored.filter(({ title }) => title === 'exact');
  const whole = scored.filter(({ title }) => title === 'whole');
  const tagged = scored.filter((one) => one.tagged);
  const partial = [
    ...scored.filter(({ title }) => title === 'start'),
    ...scored.filter(({ title }) => title === 'inside'),
  ];
  const similar = scored
    .filter(
      ({ title, score }) => title !== 'exact' && score >= SIMILAR_MIN_SCORE,
    )
    .slice(0, SIMILAR_MAX);

  const ranked = understood?.known
    ? [
        ...same,
        ...scored.filter(
          (one) => one.title === 'whole' || one.tagged || similar.includes(one),
        ),
        ...partial,
      ]
    : [...same, ...whole, ...tagged, ...partial, ...similar];

  // A Set keeps the first place each of them was given.
  return [...new Set(ranked.map(({ id }) => id))];
}

/**
 * Where the next page of matches starts, and what they were ranked by.
 *
 * It holds the last sprite shown and the place it had: by the sprite, a drawing
 * published meanwhile shifts nothing, and by the place, one deleted meanwhile
 * does not end the list. And it holds whether the service had answered, because a
 * list begun on titles alone has to be finished on them: the two rankings have
 * nothing in common to resume from.
 */
const cursorFields = z.tuple([
  z
    .string()
    .regex(/^\d{1,9}$/)
    .transform(Number),
  spriteId,
  z.enum(['meaning', 'titles']),
]);

function parseCursor(cursor: string, t: TranslateFn) {
  const fields = cursorFields.safeParse(cursor.split('|'));
  if (!fields.success) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: t('error.sprite.malformedCursor'),
    });
  }

  const [place, id, by] = fields.data;
  return { place, id, by };
}

/**
 * The gallery's search: titles, and what the drawings show.
 *
 * Every readable sprite is weighed on every search, in memory. At a few thousand
 * drawings that is a couple of milliseconds, against the hundreds the query takes
 * to be understood — so there is no index to keep, and no approximation.
 */
export async function searchSprites({
  q,
  exact,
  category,
  sort,
  seed,
  limit,
  cursor,
  reader,
  t,
}: SearchSpritesInput & { reader: Reader; t: TranslateFn }) {
  // The feed's own orderings bring their own cursors.
  const from = cursor && sort === 'match' ? parseCursor(cursor, t) : null;

  const found = await db
    .select({
      id: sprite.id,
      key: sprite.searchKey,
      category: sprite.category,
      tags: titleTag.tags,
    })
    .from(sprite)
    .leftJoin(titleTag, eq(titleTag.titleKey, sprite.searchKey))
    .leftJoin(user, eq(sprite.authorId, user.id))
    .where(and(eq(sprite.status, SPRITE_PUBLISHED), readableSprites(reader)))
    .orderBy(desc(sprite.createdAt), desc(sprite.id));
  const rows = found.map((row) => ({
    ...row,
    tags: row.tags?.split(' ').filter(Boolean) ?? [],
  }));

  // Punctuation alone asks for nothing. An emoji does, and the model reads them.
  const asks = /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(q);
  const understood =
    asks && from?.by !== 'titles'
      ? await understand({
          q,
          exact,
          // Before the category narrows them: a name is a name in all of them.
          // The tags with them, or a word only they know would be corrected.
          titleWords: [
            ...new Set(
              rows.flatMap(({ key, tags }) =>
                [key, ...tags].flatMap((one) => one.split('-')),
              ),
            ),
          ],
          reader,
        })
      : null;
  if (from?.by === 'meaning' && !understood) {
    // Not a page of something else: the browser asks again by itself.
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: t('error.internal'),
    });
  }
  const used = understood?.used ?? q;

  const ids = rank(
    category ? rows.filter((row) => row.category === category) : rows,
    searchKey(used),
    understood,
    await loadVectors(),
  );

  const page = async () => {
    if (sort !== 'match') {
      return listSpritesAmong({ ids, sort, seed, limit, cursor, reader, t });
    }

    const seen = from ? ids.indexOf(from.id) : -1;
    const start = seen >= 0 ? seen + 1 : (from?.place ?? 0);
    const end = start + limit;
    const last = ids[end - 1];

    return {
      items: await readSpritesInOrder(ids.slice(start, end), reader),
      nextCursor:
        last && end < ids.length
          ? `${end}|${last}|${understood ? 'meaning' : 'titles'}`
          : null,
    };
  };
  const { items, nextCursor } = await page();

  return {
    items,
    nextCursor,
    total: ids.length,
    /** What was searched for in place of what was typed, when that differs. */
    corrected: used === q ? null : used,
  };
}
