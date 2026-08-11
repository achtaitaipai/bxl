import { createRouter } from '@tanstack/react-router';

import { ErrorScreen, NotFoundScreen } from '#/app/components/message-screen';
import { queryClient } from '#/lib/query-client';
import { routeTree } from '#/app/routeTree.gen';

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  scrollRestoration: true,
  // Guards and loaders read and write through this client, so they share the
  // cache with the components that render it: `preload: 'intent'` above only
  // warms the data because a loader can put it exactly where `useQuery` looks.
  context: { queryClient },
  // Without these two, an unknown URL or a throw during render falls back to
  // TanStack's own screens: English, outside the design system, and the raw
  // stack on the error one.
  defaultErrorComponent: ErrorScreen,
  defaultNotFoundComponent: NotFoundScreen,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
