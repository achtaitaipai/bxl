import { useMutation } from '@tanstack/react-query';

import { useInvalidateSprites } from '#/features/sprite/api/invalidate-sprites';
import { trpc } from '#/lib/trpc';

type Options = {
  /**
   * Runs before the cache is invalidated — routes use it to navigate away, and
   * the order is the point. See below.
   */
  onSuccess?: () => void | Promise<void>;
};

/**
 * Deleting is the one mutation that leaves first and refreshes after.
 *
 * Both screens that offer it are *about* the sprite being deleted — the fiche
 * and the editor — and both read it through a query the invalidation covers.
 * Invalidating while they are still mounted refetches a row that no longer
 * exists, so the server answers `NOT_FOUND` and the author is shown « une
 * erreur est survenue » for the drawing they meant to delete, right up until
 * the navigation lands. Awaiting the caller first unmounts the screen: the
 * entry has no observer left, so the invalidation marks it stale instead of
 * asking for it again, and every list the author arrives on is active by then
 * and refetches as usual.
 */
export function useDeleteSprite({ onSuccess }: Options = {}) {
  const invalidateSprites = useInvalidateSprites();

  return useMutation(
    trpc.sprite.remove.mutationOptions({
      onSuccess: async () => {
        await onSuccess?.();
        await invalidateSprites();
      },
    }),
  );
}
