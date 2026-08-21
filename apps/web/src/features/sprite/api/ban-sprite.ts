import { useMutation } from '@tanstack/react-query';

import { useInvalidateSprites } from '#/features/sprite/api/invalidate-sprites';
import { trpc } from '#/lib/trpc';

/**
 * Takes a drawing out of the world, and puts it back.
 *
 * Two hooks rather than a toggle, because the two procedures are two: the caller
 * already knows which way it is going, and a retried request must not flip the
 * state back under whoever sent it. `sprite.like` / `sprite.unlike` are the
 * pair this copies.
 *
 * Invalidating rather than patching, for the reason `usePublishSprite` gives one
 * file over: a ban takes the sprite out of a ranked feed and turns its address
 * into a 404, so every list that was showing it is genuinely wrong afterwards —
 * and the count above the grid moves with it. The mutation lives in
 * `features/sprite` and not in a `features/moderation` of its own for a reason
 * the lint config enforces: one feature never imports another, and this has to
 * reach `useInvalidateSprites`. The same call the codebase already made about
 * `SetAvatarButton`, which is a profile write composed onto a sprite's page by
 * the route.
 */
export function useBanSprite() {
  const invalidateSprites = useInvalidateSprites();

  return useMutation(
    trpc.moderation.banSprite.mutationOptions({
      onSuccess: () => invalidateSprites(),
    }),
  );
}

export function useUnbanSprite() {
  const invalidateSprites = useInvalidateSprites();

  return useMutation(
    trpc.moderation.unbanSprite.mutationOptions({
      onSuccess: () => invalidateSprites(),
    }),
  );
}
