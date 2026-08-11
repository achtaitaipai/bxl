import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authClient } from '@repo/auth/client';
import { useTranslations } from '@repo/i18n/react';

import { authErrorMessage } from '#/features/auth/api/auth-error';
import { invalidateSession } from '#/features/auth/api/session';

export function useSignInAnonymous() {
  const queryClient = useQueryClient();
  const { t } = useTranslations();

  return useMutation({
    mutationFn: async () => {
      // Same contract as `useSignIn`, but this endpoint takes no body, so the
      // fetch hooks ride in the first argument instead of a second one.
      let retryAfter: string | null = null;
      const { error } = await authClient.signIn.anonymous({
        fetchOptions: {
          onError: ({ response }) => {
            retryAfter = response.headers.get('X-Retry-After');
          },
        },
      });
      if (error) throw new Error(authErrorMessage(t, error, retryAfter));
    },
    onSuccess: () => invalidateSession(queryClient),
  });
}
