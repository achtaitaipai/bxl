import { useQueryClient } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';

/**
 * One key for the whole feature: the public feed, `byId` and every list a
 * profile shows all go stale at once. Every write goes through this, so no list
 * can survive one.
 *
 * The profile router is in there too, and not as a courtesy: a profile *is* made
 * of sprites. Its two tabs are the feed under another filter, its drafts strip
 * is a third, and the two counters in its header are `count(*)` over the very
 * rows this invalidation is about. Leaving it out is what made a freshly drawn
 * draft land on a page that still believed its author had none — the strip is
 * rendered on a count, so a stale count is a strip that never appears.
 *
 * Two keys rather than one blunt `invalidateQueries()`: the session is not made
 * of sprites, and re-reading it on every save would cost a round trip per
 * drawing. Signing in and out is the one thing that invalidates everything —
 * see `invalidateSession`.
 */
export function useInvalidateSprites() {
  const queryClient = useQueryClient();

  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: trpc.sprite.pathKey() }),
      queryClient.invalidateQueries({ queryKey: trpc.profile.pathKey() }),
    ]);
  };
}
