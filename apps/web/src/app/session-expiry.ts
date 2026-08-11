import { isTRPCClientError } from '@trpc/client';
import type { AppRouter } from '@repo/api';

import { clearSession } from '#/features/auth/api/session';
import { queryClient } from '#/lib/query-client';
import { router } from '#/app/router';

/**
 * Sends the visitor back to sign-in when the API says the session is gone.
 *
 * The session is cached for five minutes, so a cookie revoked or expired
 * server-side stays believed for that long: the guard lets the page through
 * and every call it makes comes back UNAUTHORIZED. Without this, that reads as
 * a generic failure — an error screen, or a red line in a list — when the one
 * thing to do about it is sign in again.
 *
 * It lives in the shell because it is the only tier allowed to know about both
 * `features/auth` and the router; the cache and the tRPC client below it stay
 * unaware of the auth flow.
 */
export function watchSessionExpiry() {
  const queryCache = queryClient.getQueryCache();
  const mutationCache = queryClient.getMutationCache();

  queryCache.subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'error') {
      handle(event.action.error);
    }
  });

  mutationCache.subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'error') {
      handle(event.action.error);
    }
  });
}

function handle(error: unknown) {
  if (!isUnauthorized(error)) return;

  // Say it now rather than invalidating: the guard on the sign-in route is
  // about to read this, and a refetch would not have landed by then.
  clearSession(queryClient);

  const { pathname, href } = router.state.location;
  // A whole batch fails together, and sign-in is where an expired session is
  // already headed — either way, navigating again would only fight itself.
  if (pathname === '/sign-in') return;

  void router.navigate({ to: '/sign-in', search: { redirect: href } });
}

function isUnauthorized(error: unknown) {
  return (
    isTRPCClientError<AppRouter>(error) && error.data?.code === 'UNAUTHORIZED'
  );
}
