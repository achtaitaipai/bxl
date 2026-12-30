import { db } from '@repo/db';
import { sprite, user } from '@repo/db/schema';
import type { TranslateFn } from '@repo/i18n';
import {
  SPRITE_PUBLISHED,
  searchKey,
  spriteId,
  type SearchSpritesInput,
} from '@repo/contract/sprite';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';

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
 * How a title holds the query: as whole words, as the start of one, somewhere
 * inside, or not at all. Both arrive folded by `searchKey`.
 */
function titleMatch(title: string, query: string) {
  if (!query) return null;
  if (`-${singular(title)}-`.includes(`-${singular(query)}-`)) return 'whole';
  if (`-${title}`.includes(`-${query}`)) return 'start';
  return title.includes(query) ? 'inside' : null;
}

type Candidate = { id: string; key: string };

/**
 * Which sprites answer, best first: the ones *named* after the query, then the
 * ones that look or sound like it.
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
    .map((candidate) => ({
      id: candidate.id,
      score: score(candidate),
      title: titleMatch(candidate.key, query),
    }))
    // Stable, so that with nothing to score by the newest stay first. Compared
    // rather than subtracted: two infinities have no difference.
    .sort((a, b) => (a.score === b.score ? 0 : a.score < b.score ? 1 : -1));

  const whole = scored.filter(({ title }) => title === 'whole');
  const partial = [
    ...scored.filter(({ title }) => title === 'start'),
    ...scored.filter(({ title }) => title === 'inside'),
  ];
  const named = understood?.known ? whole : [...whole, ...partial];

  const seen = new Set(named.map(({ id }) => id));
  const similar = scored
    .filter(({ id, score }) => !seen.has(id) && score >= SIMILAR_MIN_SCORE)
    .slice(0, SIMILAR_MAX);
  for (const { id } of similar) seen.add(id);
  const guesses = partial.filter(({ id }) => !seen.has(id));

  return [...named, ...similar, ...guesses].map(({ id }) => id);
}

/**
 * Where a page of matches starts. The cursor holds the last sprite shown and the
 * place it had: by the sprite, a drawing published meanwhile shifts nothing, and
 * by the place, one deleted meanwhile does not end the list.
 */
function startAfter(ids: string[], cursor: string, message: string): number {
  const [place = '', id] = cursor.split('|');
  if (!/^\d{1,9}$/.test(place) || !spriteId.safeParse(id).success) {
    throw new TRPCError({ code: 'BAD_REQUEST', message });
  }

  const found = ids.indexOf(id ?? '');
  return found >= 0 ? found + 1 : Number(place);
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
  const rows = await db
    .select({
      id: sprite.id,
      key: sprite.searchKey,
      category: sprite.category,
    })
    .from(sprite)
    .leftJoin(user, eq(sprite.authorId, user.id))
    .where(and(eq(sprite.status, SPRITE_PUBLISHED), readableSprites(reader)))
    .orderBy(desc(sprite.createdAt), desc(sprite.id));

  // Punctuation alone asks for nothing. An emoji does, and the model reads them.
  const asks = /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(q);
  const understood = asks
    ? await understand({
        q,
        exact,
        // Before the category narrows them: a name is a name in all of them.
        titleWords: [...new Set(rows.flatMap(({ key }) => key.split('-')))],
        reader,
      })
    : null;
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

    const start = cursor
      ? startAfter(ids, cursor, t('error.sprite.malformedCursor'))
      : 0;
    const end = start + limit;
    const last = ids[end - 1];

    return {
      items: await readSpritesInOrder(ids.slice(start, end), reader),
      nextCursor: last && end < ids.length ? `${end}|${last}` : null,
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
