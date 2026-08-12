import { useQueryClient } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';

/**
 * One key for the whole feature: the public feed, `mine` and `byId` all go
 * stale at once. Every write goes through this, so no list can survive one.
 */
export function useInvalidateSprites() {
  const queryClient = useQueryClient();

  return () =>
    queryClient.invalidateQueries({ queryKey: trpc.sprite.pathKey() });
}
