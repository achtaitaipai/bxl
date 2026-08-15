import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { SpriteCategory } from '@repo/contract/sprite';

import { FEED_STALE_TIME } from '#/lib/query-client';
import { trpc } from '#/lib/trpc';

/**
 * How long a feed is, asked apart from its pages.
 *
 * The two filters and nothing else — the ordering does not change how many there
 * are, and a shuffle changes it least of all. Which is also why this is not part
 * of `SpriteFeed` in `get-sprites`: the same page holds two queries, and this one
 * is deliberately keyed on less, so switching sort leaves the number alone
 * instead of counting the same rows again.
 */
export type SpriteCountInput = {
  category?: SpriteCategory;
  q?: string;
};

export const spriteCountQueryOptions = ({
  category,
  q,
}: SpriteCountInput = {}) =>
  trpc.sprite.count.queryOptions(
    { category, q },
    {
      staleTime: FEED_STALE_TIME,
      // The number sits in a sentence the reader is looking at while they type.
      // Without this it goes blank between two keystrokes and the words after it
      // jump left, then back — so the previous count holds until the new one
      // lands, the way the suggestions do.
      placeholderData: keepPreviousData,
    },
  );

export function useSpriteCountQuery(input: SpriteCountInput) {
  return useQuery(spriteCountQueryOptions(input));
}
