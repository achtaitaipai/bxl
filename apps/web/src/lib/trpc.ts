import {
  createTRPCClient,
  httpBatchLink,
  httpSubscriptionLink,
  splitLink,
} from '@trpc/client';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
import type { AppRouter } from '@repo/api';
import { env } from '@repo/env/web';

import { queryClient } from '#/lib/query-client';

const url = `${env.PUBLIC_SERVER_URL}/trpc`;

export const trpcClient = createTRPCClient<AppRouter>({
  links: [
    splitLink({
      // Queries and mutations batch over POST; a subscription can do neither —
      // the server answers it over GET as an event stream that stays open.
      condition: (op) => op.type === 'subscription',
      true: httpSubscriptionLink({
        url,
        // This link is built on the browser's own EventSource rather than on
        // fetch, so there is no `fetch` option to pass here and no header can
        // be set on the request at all. The session cookie is therefore the only
        // credential that can travel, and this flag is the only thing that lets
        // it — `apps/server` already answers with a concrete origin and
        // `Access-Control-Allow-Credentials`, which is what the browser wants
        // in return.
        eventSourceOptions: { withCredentials: true },
      }),
      false: httpBatchLink({
        url,
        // Carry cross-origin credentials so a future session cookie just works.
        fetch: (input, options) =>
          fetch(input, { ...options, credentials: 'include' }),
      }),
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
