import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authClient } from '@repo/auth/client';
import { useTranslations } from '@repo/i18n/react';

import { authErrorMessage } from '#/features/auth/api/auth-error';
import { invalidateSession } from '#/features/auth/api/session';

export type SignInCredentials = {
  email: string;
  password: string;
};

export function useSignIn() {
  const queryClient = useQueryClient();
  const { t } = useTranslations();

  return useMutation({
    mutationFn: async (credentials: SignInCredentials) => {
      // Better Auth returns its failures rather than throwing; react-query
      // needs a rejection to enter its error state. The retry delay of a rate
      // limit only reaches us through the response hook, hence the capture.
      let retryAfter: string | null = null;
      const { error } = await authClient.signIn.email(credentials, {
        onError: ({ response }) => {
          retryAfter = response.headers.get('X-Retry-After');
        },
      });
      // The message can be empty — the caller owns the fallback wording, so it
      // stays translatable.
      if (error) throw new Error(authErrorMessage(t, error, retryAfter));
    },
    onSuccess: () => invalidateSession(queryClient),
  });
}
