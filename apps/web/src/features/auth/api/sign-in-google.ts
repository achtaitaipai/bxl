import { useMutation } from '@tanstack/react-query';
import { authClient } from '@repo/auth/client';
import { env } from '@repo/env/web';
import { useTranslations } from '@repo/i18n/react';

import { authErrorMessage } from '#/features/auth/api/auth-error';
import { rememberBackTo } from '#/features/auth/api/pending-back-to';
import type { BackTo } from '#/hooks/use-back-to';

export type SignInGoogleOptions = {
  /** The `?redirect=` the sign-in page arrived with, if any. */
  redirect?: string;
  /** The entry's own way back — see `pending-back-to`. */
  from?: BackTo;
};

/**
 * The only door: signing in with Google, which is also signing up with Google.
 * Better Auth decides which of the two it was, and says so by sending a brand
 * new account to `newUserCallbackURL` instead.
 *
 * It is a mutation with no `onSuccess`, which is the shape of every OAuth
 * sign-in and worth stating: success is a full-page navigation to Google, so the
 * tab that called this is gone before any callback of ours could run. Nothing
 * here invalidates the session — the page landed on after the round trip is a
 * cold boot of the app, which reads the session for the first time anyway. Only
 * the failure path returns here at all.
 *
 * The three URLs are absolute, and that is not a stylistic choice. Better Auth
 * redirects to them from the callback, which is a request to the *server* — so a
 * relative `/welcome` would resolve against the API's origin, which in dev is a
 * different port and in production may be a different host. Each is checked
 * against `trustedOrigins` before it is stored, so the web origin has to be in
 * that list; it is, as `CORS_ORIGIN`.
 */
export function useSignInGoogle() {
  const { t } = useTranslations();

  return useMutation({
    mutationFn: async ({ redirect, from }: SignInGoogleOptions) => {
      // Before the redirect rather than after it: there is no after.
      rememberBackTo(from);

      let retryAfter: string | null = null;
      const urls = {
        // Where a returning reader lands: the page they were on, with the
        // action they were in the middle of still in its query string.
        callbackURL: absolute(redirect ?? '/'),
        // Where a new account lands instead. It carries the same address
        // onward, because being new must not cost somebody the thing they came
        // to do — `/welcome` hands it back on its way out.
        newUserCallbackURL: absolute(welcomePath(redirect)),
        // Better Auth appends `?error=<code>` to this one.
        errorCallbackURL: absolute('/sign-in'),
      };
      const fetchOptions = {
        onError: ({ response }: { response: Response }) => {
          retryAfter = response.headers.get('X-Retry-After');
        },
      };

      // The one line of this app that is not the same under test. Google's token
      // endpoint is hardcoded inside Better Auth, so a suite cannot stand a fake
      // Google up on localhost; it stands up a real OpenID provider and names it
      // here. Everything past this call — the callback, the guest linking, the
      // hook that draws a name, `/welcome` — is one code path either way.
      const provider = env.PUBLIC_E2E_OAUTH_PROVIDER;
      const { error } = provider
        ? await authClient.signIn.oauth2(
            { providerId: provider, ...urls },
            fetchOptions,
          )
        : await authClient.signIn.social(
            { provider: 'google', ...urls },
            fetchOptions,
          );

      if (error) throw new Error(authErrorMessage(t, error, retryAfter));
    },
  });
}

function absolute(path: string): string {
  return new URL(path, window.location.origin).toString();
}

function welcomePath(redirect: string | undefined): string {
  if (!redirect) return '/welcome';

  // Built by hand rather than through the router: what this produces is a
  // string for a server to store and hand back later, not a navigation.
  return `/welcome?${new URLSearchParams({ redirect }).toString()}`;
}
