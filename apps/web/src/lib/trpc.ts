import { createTRPCClient, httpBatchLink } from '@trpc/client';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
import type { AppRouter } from '@repo/api';
import { env } from '@repo/env/web';

import { queryClient } from '#/lib/query-client';

export const trpcClient = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: `${env.PUBLIC_SERVER_URL}/trpc`,
      // Carry cross-origin credentials so a future session cookie just works.
      fetch: (url, options) =>
        fetch(url, { ...options, credentials: 'include' }),
    }),
  ],
});

/**
 * The options factory, built once here rather than handed out by a `useTRPC()`
 * hook — tRPC's documented setup for an SPA with a single client.
 *
 * The React context version buys nothing in this app: there is one browser, one
 * cache, and `queryClient` is already the module singleton the router is handed
 * as context. What it costs is real, though — a proxy only reachable from a
 * hook is a proxy no route loader can use, which is what confines every fetch
 * to render time. This object is the same one either way, and the keys it
 * builds are the ones the components read, so a loader can warm exactly the
 * entry a `useQuery` is about to ask for.
 */
export const trpc = createTRPCOptionsProxy<AppRouter>({
  client: trpcClient,
  queryClient,
});
