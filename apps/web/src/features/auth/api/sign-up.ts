import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authClient } from '@repo/auth/client';
import { useTranslations } from '@repo/i18n/react';

import { authErrorMessage } from '#/features/auth/api/auth-error';
import { invalidateSession } from '#/features/auth/api/session';

export type SignUpCredentials = {
  name: string;
  email: string;
  password: string;
};

export function useSignUp() {
  const queryClient = useQueryClient();
  const { t } = useTranslations();

  return useMutation({
    mutationFn: async (credentials: SignUpCredentials) => {
      // Same contract as `useSignIn`: turn Better Auth's returned error into a
      // rejection, and leave the fallback wording to the caller.
      let retryAfter: string | null = null;
      const { error } = await authClient.signUp.email(credentials, {
        onError: ({ response }) => {
          retryAfter = response.headers.get('X-Retry-After');
        },
      });
      if (error) throw new Error(authErrorMessage(t, error, retryAfter));
    },
    onSuccess: () => invalidateSession(queryClient),
  });
}
