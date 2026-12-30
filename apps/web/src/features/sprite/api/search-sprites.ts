import { useState } from 'react';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import {
  DEFAULT_SPRITE_SEARCH_SORT,
  SPRITE_PAGE_SIZE,
  type SpriteCategory,
  type SpriteSearchSort,
} from '@repo/contract/sprite';

import { FEED_STALE_TIME } from '#/lib/query-client';
import { trpc } from '#/lib/trpc';
import { getNextPageParam } from '#/utils/pagination';

export type SpriteSearch = {
  q: string;
  /** Take the query at its word, spelling included. */
  exact?: boolean;
  category?: SpriteCategory;
  sort?: SpriteSearchSort;
  seed?: number;
};

export const spriteSearchQueryOptions = ({
  q,
  exact = false,
  category,
  sort = DEFAULT_SPRITE_SEARCH_SORT,
  seed,
}: SpriteSearch) =>
  trpc.sprite.search.infiniteQueryOptions(
    {
      q,
      exact,
      category,
      sort,
      // As in `spriteListQueryOptions`: read by one sort, part of every key.
      seed: sort === 'random' ? seed : undefined,
      limit: SPRITE_PAGE_SIZE,
    },
    {
      getNextPageParam,
      staleTime: FEED_STALE_TIME,
      // An answer nobody waits for any more is called off, so that a fast
      // typist does not queue five searches behind the one they mean.
      trpc: { abortOnUnmount: true },
    },
  );

export function useSpriteSearchQuery({
  q,
  ...search
}: Omit<SpriteSearch, 'q'> & { q?: string }) {
  const searching = q !== undefined;
  // Whether the search under way has been answered once. The observer remembers
  // its last data for as long as it is mounted, which is to say across a search
  // that was cleared — and that one's drawings are nobody's placeholder.
  const [answered, setAnswered] = useState(false);
  if (answered && !searching) setAnswered(false);

  const query = useInfiniteQuery({
    ...spriteSearchQueryOptions({ q: q ?? '', ...search }),
    enabled: searching,
    // The wall keeps the last answer until the next one lands, rather than going
    // blank at every letter.
    placeholderData: answered ? keepPreviousData : undefined,
  });
  if (searching && !answered && query.data) setAnswered(true);

  return query;
}
