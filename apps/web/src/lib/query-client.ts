import { QueryClient } from '@tanstack/react-query';
import { isTRPCClientError } from '@trpc/client';
import type { AppRouter } from '@repo/api';

const MAX_RETRIES = 3;

/**
 * Long enough that a loader's prefetch is still fresh when the component it
 * warmed finally mounts. At the default of `0` every prefetch is stale on
 * arrival, so `useQuery` refetches on mount and the loader buys a filled cache
 * at the price of a second request — which is most of what `defaultPreload:
 * 'intent'` was for. Hovering a link and clicking it is seconds apart; this is
 * sized for that gap, not for how long the data stays true.
 */
const STALE_TIME = 30 * 1000;

/**
 * Well past `STALE_TIME`: an evicted entry is a pending state on the way back,
 * and returning to the feed is the most travelled navigation in the app.
 */
const GC_TIME = 5 * 60 * 1000;

/**
 * A 4xx will not turn into a 2xx by asking again — only transport failures are
 * worth repeating. Without this, a NOT_FOUND sits in `isPending` for several
 * seconds of backoff before the UI is allowed to say so.
 */
function retryUnlessClientError(failureCount: number, error: Error) {
  if (isTRPCClientError<AppRouter>(error)) {
    const status = error.data?.httpStatus;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return false;
    }
  }

  return failureCount < MAX_RETRIES;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: retryUnlessClientError,
      staleTime: STALE_TIME,
      gcTime: GC_TIME,
      // The feed is ranked by like count, so any refetch can reorder it. Doing
      // that because a window regained focus moves the rows under whoever was
      // reading them — the same reason a like never re-sorts the list it is in.
      refetchOnWindowFocus: false,
    },
  },
});
