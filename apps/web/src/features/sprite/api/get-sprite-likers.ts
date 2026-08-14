import { useInfiniteQuery } from '@tanstack/react-query';
import { SPRITE_PAGE_SIZE } from '@repo/contract/sprite';

import { getNextPageParam } from '#/features/sprite/api/get-sprites';
import { trpc } from '#/lib/trpc';

/** Who liked one sprite, most recent first — the list behind the count. */
export const spriteLikersQueryOptions = (id: string) =>
  trpc.sprite.likers.infiniteQueryOptions(
    { id, limit: SPRITE_PAGE_SIZE },
    { getNextPageParam },
  );

/**
 * `enabled` rather than a query mounted with the dialog: the fiche renders the
 * trigger for every sprite it shows, and nobody opens most of them. The request
 * leaves on the first opening and the answer is cached from then on.
 */
export function useSpriteLikersQuery(id: string, enabled: boolean) {
  return useInfiniteQuery({ ...spriteLikersQueryOptions(id), enabled });
}
