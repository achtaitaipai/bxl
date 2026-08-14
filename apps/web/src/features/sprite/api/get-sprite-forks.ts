import { useInfiniteQuery } from '@tanstack/react-query';
import { SPRITE_PAGE_SIZE } from '@repo/contract/sprite';

import { getNextPageParam } from '#/features/sprite/api/get-sprites';
import { trpc } from '#/lib/trpc';

/**
 * What was drawn out of one sprite — the list behind the fork count.
 *
 * The server serves these through the feed's own query, so a page holds whole
 * sprites: the dialog shows the drawings themselves rather than a list of
 * titles.
 */
export const spriteForksQueryOptions = (id: string) =>
  trpc.sprite.forks.infiniteQueryOptions(
    { id, limit: SPRITE_PAGE_SIZE },
    { getNextPageParam },
  );

/** Idle until the dialog is opened — see the note on the likers' own hook. */
export function useSpriteForksQuery(id: string, enabled: boolean) {
  return useInfiniteQuery({ ...spriteForksQueryOptions(id), enabled });
}
