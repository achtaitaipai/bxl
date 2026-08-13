import { useMutation } from '@tanstack/react-query';

import { useInvalidateSprites } from '#/features/sprite/api/invalidate-sprites';
import { trpc } from '#/lib/trpc';

/**
 * Sends a draft out into the world. There is no hook for the other direction,
 * the server having no procedure for it.
 *
 * Invalidating rather than patching the cache, unlike the like button next
 * door: publishing puts the sprite into a ranked feed and onto an address that
 * was answering a 404, so every list that was not showing it is genuinely
 * wrong afterwards. A like only moves a number, which is why that one refuses
 * to refetch.
 */
export function usePublishSprite() {
  const invalidateSprites = useInvalidateSprites();

  return useMutation(
    trpc.sprite.publish.mutationOptions({
      onSuccess: () => invalidateSprites(),
    }),
  );
}
