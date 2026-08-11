import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authClient } from '@repo/auth/client';

import { invalidateSession } from '#/features/auth/api/session';

type Options = {
  /** Runs once the session is invalidated — callers use it to navigate away. */
  onSuccess?: () => void | Promise<void>;
};

export function useSignOut({ onSuccess }: Options = {}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => authClient.signOut(),
    onSuccess: async () => {
      await invalidateSession(queryClient);
      await onSuccess?.();
    },
  });
}
