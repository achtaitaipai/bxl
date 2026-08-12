import { useInfiniteQuery } from '@tanstack/react-query';
import { SPRITE_PAGE_SIZE, type SpriteCategory } from '@repo/contract/sprite';

import { trpc } from '#/lib/trpc';

// The server returns `nextCursor: null` on the last page; react-query wants
// `undefined` to stop asking. Both paginated lists share it.
const getNextPageParam = (lastPage: { nextCursor: string | null }) =>
  lastPage.nextCursor ?? undefined;

/** The public feed, optionally narrowed to one category. */
export const spriteListQueryOptions = (category?: SpriteCategory) =>
  trpc.sprite.list.infiniteQueryOptions(
    { category, limit: SPRITE_PAGE_SIZE },
    { getNextPageParam },
  );

/** The signed-in user's own sprites. Scoped to the owner server-side. */
export const mySpritesQueryOptions = () =>
  trpc.sprite.mine.infiniteQueryOptions(
    { limit: SPRITE_PAGE_SIZE },
    { getNextPageParam },
  );

export function useSpriteListQuery(category?: SpriteCategory, mine = false) {
  return useInfiniteQuery(
    mine ? mySpritesQueryOptions() : spriteListQueryOptions(category),
  );
}

export function useMySpritesQuery() {
  return useInfiniteQuery(mySpritesQueryOptions());
}
