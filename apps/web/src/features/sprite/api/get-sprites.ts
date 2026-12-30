import { useInfiniteQuery } from '@tanstack/react-query';
import {
  DEFAULT_SPRITE_SORT,
  SPRITE_PAGE_SIZE,
  type SpriteCategory,
  type SpriteSort,
} from '@repo/contract/sprite';

import { FEED_STALE_TIME } from '#/lib/query-client';
import { trpc } from '#/lib/trpc';
import { getNextPageParam } from '#/utils/pagination';

/** What the feed is narrowed and ordered by. */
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
      // Read by « at random » alone. Dropped for every other sort rather than
      // sent and ignored: it is part of the query key, and a seed left over
      // from a shuffle would split their cache for nothing.
      seed: sort === 'random' ? seed : undefined,
      limit: SPRITE_PAGE_SIZE,
    },
    { getNextPageParam, staleTime: FEED_STALE_TIME },
  );

/**
 * `enabled` is off while a search is on: what is already cached of the feed is
 * still handed back — it is what stays on screen until the first answer — but
 * nothing is fetched for a page the reader has left.
 */
export function useSpriteListQuery(
  feed: SpriteFeed,
  { enabled = true }: { enabled?: boolean } = {},
) {
  return useInfiniteQuery({ ...spriteListQueryOptions(feed), enabled });
}
