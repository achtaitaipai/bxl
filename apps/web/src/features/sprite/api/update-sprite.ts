import { useMutation } from '@tanstack/react-query';

import { useInvalidateSprites } from '#/features/sprite/api/invalidate-sprites';
import { trpc } from '#/lib/trpc';

type Options = {
  /** Runs once the cache is invalidated — routes use it to navigate away. */
  onSuccess?: () => void | Promise<void>;
  /**
   * Whether saving refreshes the feature's queries on its own.
   *
   * Off where the save is the first half of one gesture rather than the whole
   * of it — « enregistrer et publier », on the edit screen — so that the
   * gesture costs one round of refetches instead of two. The screen that turns
   * it off owes the invalidation at the end of the gesture, whichever way it
   * ended.
   */
  invalidate?: boolean;
};

export function useUpdateSprite({
  onSuccess,
  invalidate = true,
}: Options = {}) {
  const invalidateSprites = useInvalidateSprites();

  return useMutation(
    trpc.sprite.update.mutationOptions({
      onSuccess: async () => {
        if (invalidate) await invalidateSprites();
        await onSuccess?.();
      },
    }),
  );
}
