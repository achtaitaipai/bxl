import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { SpriteCategory } from '@repo/contract/sprite';

import { FEED_STALE_TIME } from '#/lib/query-client';
import { trpc } from '#/lib/trpc';

/**
 * How long a feed is, asked apart from its pages.
 *
 * The category and nothing else — the ordering does not change how many there
 * are, and a shuffle changes it least of all. Which is also why this is not part
 * of `SpriteFeed` in `get-sprites`: the same page holds two queries, and this one
 * is deliberately keyed on less, so switching sort leaves the number alone
 * instead of counting the same rows again.
 */
export type SpriteCountInput = {
  category?: SpriteCategory;
};

export const spriteCountQueryOptions = ({ category }: SpriteCountInput = {}) =>
  trpc.sprite.count.queryOptions(
    { category },
    {
      staleTime: FEED_STALE_TIME,
      // Without this the number goes blank between two categories, and whatever
      // stands beside it jumps left, then back.
      placeholderData: keepPreviousData,
    },
  );

/** Not asked for during a search, which counts its own answers. */
export function useSpriteCountQuery(
  input: SpriteCountInput,
  { enabled = true }: { enabled?: boolean } = {},
) {
  return useQuery({ ...spriteCountQueryOptions(input), enabled });
}
