import { useMutation, useQueryClient } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';

/**
 * Wears one of the reader's own drawings, or takes it off.
 *
 * Invalidated rather than patched, and widely: an avatar is the one thing that
 * appears beside every sprite its owner ever drew, so there is no small set of
 * cached rows to rewrite. The sprite key covers those bylines; the profile key
 * covers the header of the page it is worn on.
 *
 * Nothing optimistic here either, unlike a like. The button is on the drawing
 * being worn and its label flips between « en faire mon avatar » and the way
 * back — guessing that flip and undoing it on a refusal would cost more than
 * the round trip it saves.
 */
export function useSetAvatar() {
  const queryClient = useQueryClient();

  return useMutation(
    trpc.profile.setAvatar.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: trpc.profile.pathKey() }),
          queryClient.invalidateQueries({ queryKey: trpc.sprite.pathKey() }),
        ]);
      },
    }),
  );
}
