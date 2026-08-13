import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query';
import {
  DEFAULT_SPRITE_SORT,
  SPRITE_PAGE_SIZE,
  type SpriteCategory,
  type SpriteSort,
} from '@repo/contract/sprite';

import { trpc } from '#/lib/trpc';

// The server returns `nextCursor: null` on the last page; react-query wants
// `undefined` to stop asking. Both paginated lists share it.
const getNextPageParam = (lastPage: { nextCursor: string | null }) =>
  lastPage.nextCursor ?? undefined;

/** What the feed is narrowed and ordered by — the home page's URL, in short. */
export type SpriteFeed = {
  category?: SpriteCategory;
  q?: string;
  sort?: SpriteSort;
  seed?: number;
};

/** The public feed, optionally narrowed to one category. */
export const spriteListQueryOptions = ({
  category,
  q,
  sort = DEFAULT_SPRITE_SORT,
  seed,
}: SpriteFeed = {}) =>
  trpc.sprite.list.infiniteQueryOptions(
    {
      category,
      q,
      sort,
      // Read by « au hasard » alone. Dropped for every other sort rather than
      // sent and ignored: it is part of the query key, and a seed left over
      // from a shuffle would split their cache for nothing.
      seed: sort === 'random' ? seed : undefined,
      limit: SPRITE_PAGE_SIZE,
    },
    { getNextPageParam },
  );

/** The signed-in user's own sprites. Scoped to the owner server-side. */
export const mySpritesQueryOptions = () =>
  trpc.sprite.mine.infiniteQueryOptions(
    { limit: SPRITE_PAGE_SIZE },
    { getNextPageParam },
  );

/** How many suggestions the search field offers at once. */
export const SPRITE_SUGGESTION_COUNT = 6;

/**
 * What the autocompletion proposes — the feed's own procedure, asked for one
 * short page.
 *
 * The same query rather than one of its own, because it answers the same
 * question and brings the `pixels` along: a suggestion can show the drawing it
 * is about. `sort` is pinned to the default rather than following the feed's —
 * a suggestion dealt « au hasard » would move between two keystrokes.
 *
 * A plain query beside the feed's infinite one: tRPC keys the two apart, so
 * neither serves the other's pages.
 */
export const spriteSuggestionsQueryOptions = (q: string) =>
  trpc.sprite.list.queryOptions(
    { q, sort: DEFAULT_SPRITE_SORT, limit: SPRITE_SUGGESTION_COUNT },
    {
      // Below the contract's minimum there is nothing to ask for, and an empty
      // field would otherwise fetch the whole ranking.
      enabled: q.length > 0,
      // The previous suggestions stay on screen while the next ones are in
      // flight, so the list does not blink empty between two letters.
      placeholderData: keepPreviousData,
    },
  );

export function useSpriteListQuery(feed: SpriteFeed) {
  return useInfiniteQuery(spriteListQueryOptions(feed));
}

export function useSpriteSuggestionsQuery(q: string) {
  return useQuery(spriteSuggestionsQueryOptions(q));
}

export function useMySpritesQuery() {
  return useInfiniteQuery(mySpritesQueryOptions());
}
