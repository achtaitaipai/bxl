import { useMutation, useQueryClient } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';

/**
 * Writes the whole profile form.
 *
 * Everything it touches is invalidated rather than rewritten in place, which is
 * the opposite call from `useToggleSpriteLike` — and for the opposite reason.
 * A like must not re-sort the list under the reader; a rename has to reach the
 * byline of every sprite the author has ever drawn, and there is no way to find
 * those cards without asking the server again.
 *
 * The handle is the one field that moves the reader: the page they are on is
 * addressed by it, so the caller navigates to the new one before the old query
 * has anything left to say.
 */
export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation(
    trpc.profile.update.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          // The page itself — old handle and new, since only one of them is the
          // address the reader is standing on.
          queryClient.invalidateQueries({ queryKey: trpc.profile.pathKey() }),
          // And every list carrying a byline, which a rename or a new avatar
          // has just made stale. The same one key the sprite feature
          // invalidates itself with — see `useInvalidateSprites`.
          queryClient.invalidateQueries({ queryKey: trpc.sprite.pathKey() }),
        ]);
      },
    }),
  );
}
