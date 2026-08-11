import { useMutation } from '@tanstack/react-query';

import { useInvalidateJokes } from '#/features/joke/api/invalidate-jokes';
import { trpc } from '#/lib/trpc';

type Options = {
  /** Runs once the cache is invalidated — routes use it to navigate away. */
  onSuccess?: () => void | Promise<void>;
};

export function useUpdateJoke({ onSuccess }: Options = {}) {
  const invalidateJokes = useInvalidateJokes();

  return useMutation(
    trpc.joke.update.mutationOptions({
      onSuccess: async () => {
        await invalidateJokes();
        await onSuccess?.();
      },
    }),
  );
}
