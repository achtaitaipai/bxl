import { useInfiniteQuery } from '@tanstack/react-query';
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
  sort?: SpriteSort;
  seed?: number;
};

/** The public feed, optionally narrowed to one category. */
export const spriteListQueryOptions = ({
  category,
  sort = DEFAULT_SPRITE_SORT,
  seed,
}: SpriteFeed = {}) =>
  trpc.sprite.list.infiniteQueryOptions(
    {
      category,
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

export function useSpriteListQuery(feed: SpriteFeed) {
  return useInfiniteQuery(spriteListQueryOptions(feed));
}

export function useMySpritesQuery() {
  return useInfiniteQuery(mySpritesQueryOptions());
}
