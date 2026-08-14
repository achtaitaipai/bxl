import { createRouter } from '@tanstack/react-router';

import { ErrorScreen, NotFoundScreen } from '#/app/components/message-screen';
import { queryClient } from '#/lib/query-client';
import { routeTree } from '#/app/routeTree.gen';

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  scrollRestoration: true,
  // The address, rather than the history entry it is being read on — which is
  // what the router keys by on its own.
  //
  // Following a sprite and pressing « Retour » is not a « back »: the link is a
  // link, so it pushes a new entry, and a new entry has never been scrolled.
  // Keyed by entry the feed comes back at the top, a hundred drawings above
  // where the reader left off; keyed by address it comes back where they left
  // it, which is the only reason the way back is worth offering over the
  // browser's own button.
  //
  // A filter, a sort and a size are all in the address, so two feeds are two
  // keys and neither restores into the other. What it does mean is that any
  // road to a page the reader has already scrolled lands where they were — the
  // masthead as much as « Retour ». For a feed that is the same promise; there
  // is no page here for which it is the wrong one.
  getScrollRestorationKey: (location) => location.href,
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
