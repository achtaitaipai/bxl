import { useMutation } from '@tanstack/react-query';
import { useQueryClient } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';

/**
 * Closes an account, and opens it again.
 *
 * Both keys, and this one is not a courtesy either: closing an account takes
 * every drawing it ever made out of every feed at once, so `sprite` goes stale
 * as thoroughly as `profile` does — more thoroughly, since the profile that was
 * open is only one of the pages that changed. `useInvalidateSprites` says the
 * same thing from the other feature, and this cannot import it: one feature
 * never imports another. Two lines rather than a shared helper in the shared
 * tier, because the day a third caller wants it is the day it is worth moving.
 */
function useInvalidateEverythingAuthored() {
  const queryClient = useQueryClient();

  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: trpc.profile.pathKey() }),
      queryClient.invalidateQueries({ queryKey: trpc.sprite.pathKey() }),
    ]);
  };
}

export function useBanUser() {
  const invalidate = useInvalidateEverythingAuthored();

  return useMutation(
    trpc.moderation.banUser.mutationOptions({ onSuccess: () => invalidate() }),
  );
}

export function useUnbanUser() {
  const invalidate = useInvalidateEverythingAuthored();

  return useMutation(
    trpc.moderation.unbanUser.mutationOptions({
      onSuccess: () => invalidate(),
    }),
  );
}
