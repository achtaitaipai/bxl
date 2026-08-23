import { useMutation } from '@tanstack/react-query';

import { useInvalidateSprites } from '#/features/sprite/api/invalidate-sprites';
import { trpc } from '#/lib/trpc';

/**
 * Puts the reader's name under a drawing the gallery inherited.
 *
 * Invalidating rather than patching, and this one moves more than the byline it
 * writes: the sprite joins its new author's gallery and their profile's count,
 * the fiche gains « Edit » and « Delete » because `isOwner` is read off the row,
 * and the item that opened this dialog has to stop being offered. Every one of
 * those comes back with the refetch, and `useInvalidateSprites` already covers
 * the profile router for exactly this kind of reason.
 */
export function useClaimSprite() {
  const invalidateSprites = useInvalidateSprites();

  return useMutation(
    trpc.sprite.claim.mutationOptions({
      onSuccess: () => invalidateSprites(),
    }),
  );
}
