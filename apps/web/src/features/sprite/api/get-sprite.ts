import { useQuery } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';

/**
 * A single sprite, for the edit screen. `byId` is scoped to the owner
 * server-side: someone else's sprite reads as a 404 here, whatever the id in the
 * URL.
 */
export const spriteQueryOptions = (id: string) =>
  trpc.sprite.byId.queryOptions({ id });

export function useSpriteQuery(id: string) {
  return useQuery(spriteQueryOptions(id));
}
