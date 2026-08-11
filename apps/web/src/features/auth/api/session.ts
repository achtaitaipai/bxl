import type { QueryClient } from '@tanstack/react-query';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { authClient, type Session as SignedIn } from '@repo/auth/client';

/** `null` is an answer, not a missing one: the visitor is signed out. */
export type Session = SignedIn | null;

// A single query key for the session, so `beforeLoad` guards and components
// read the same cache entry — the guard warms it, the component reuses it.
//
// `queryOptions()` rather than a bare object: it is what ties the key to the
// data type, so `useQuery` and `ensureQueryData` both hand back a `Session`
// instead of falling back to `any`.
export const sessionQueryOptions = queryOptions({
  queryKey: ['session'] as const,
  queryFn: async (): Promise<Session> => {
    const { data } = await authClient.getSession();
    return data ?? null;
  },
  // The cookie is the source of truth; re-checking on every mount would flicker.
  staleTime: 5 * 60 * 1000,
  // Guards block on this one, and nothing renders while they wait. The default
  // policy — four attempts over some seven seconds — is spent twice over when
  // the guard then redirects to a route that asks again, so a visitor with no
  // network watches a blank screen for a quarter of a minute. One quick retry
  // covers a blip; past that the guard is better off with its answer.
  retry: 1,
  retryDelay: 500,
});

/** For components. Guards use `getSession` instead — they run outside React. */
export function useSession() {
  return useQuery(sessionQueryOptions);
}

export async function getSession(queryClient: QueryClient) {
  try {
    return await queryClient.ensureQueryData(sessionQueryOptions);
  } catch {
    // A guard has to answer yes or no, and an unanswered question is not a
    // session: an unreachable API means the visitor gets the sign-in screen
    // — which fails loudly on its own if the network really is down — rather
    // than the generic error screen, which says nothing they can act on.
    return null;
  }
}

// Called after sign-in / sign-up / sign-out so guards and UI see the change
// without a full reload.
export function invalidateSession(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    queryKey: sessionQueryOptions.queryKey,
  });
}

/**
 * Records that there is no session, without asking the server first.
 *
 * Invalidating would not do: it leaves the stale entry in place until the
 * refetch lands, and `ensureQueryData` hands that entry to the next guard —
 * which would send the visitor straight back to the page that just rejected
 * them. This is for the one case where the answer is already known because the
 * API said so: a 401 on any other call.
 */
export function clearSession(queryClient: QueryClient) {
  queryClient.setQueryData(sessionQueryOptions.queryKey, null);
}
