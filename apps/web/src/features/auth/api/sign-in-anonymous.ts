import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authClient } from '@repo/auth/client';
import { useTranslations } from '@repo/i18n/react';

import { attemptAuth } from '#/features/auth/api/auth-error';
import { invalidateSession } from '#/features/auth/api/session';

export function useSignInAnonymous() {
  const queryClient = useQueryClient();
  const { t } = useTranslations();

  return useMutation({
    mutationFn: () =>
      // The one sign-in that takes no body, so the fetch hooks ride inside the
      // first argument rather than as a second one — `useSignInGoogle` passes
      // them the usual way. `attemptAuth` does not care which: it hands them to
      // whatever this callback does with them.
      attemptAuth(t, (fetchOptions) =>
        authClient.signIn.anonymous({ fetchOptions }),
      ),
    onSuccess: () => invalidateSession(queryClient),
  });
}
