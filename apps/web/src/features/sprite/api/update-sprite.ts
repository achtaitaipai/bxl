import { useMutation } from '@tanstack/react-query';

import { useInvalidateSprites } from '#/features/sprite/api/invalidate-sprites';
import { trpc } from '#/lib/trpc';

type Options = {
  /** Runs once the cache is invalidated — routes use it to navigate away. */
  onSuccess?: () => void | Promise<void>;
};

export function useUpdateSprite({ onSuccess }: Options = {}) {
  const invalidateSprites = useInvalidateSprites();

  return useMutation(
    trpc.sprite.update.mutationOptions({
      onSuccess: async () => {
        await invalidateSprites();
        await onSuccess?.();
      },
    }),
  );
}
