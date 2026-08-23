import type { QueryClient } from '@tanstack/react-query';
import {
  HeadContent,
  Outlet,
  createRootRouteWithContext,
  useRouterState,
} from '@tanstack/react-router';
import { t } from '@repo/i18n';

import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools';
import { TanStackDevtools } from '@tanstack/react-devtools';

import { AppHeader } from '#/app/components/app-header';
import { GuestNotice } from '#/app/components/guest-notice';
import { useRestoreBackTo } from '#/features/auth/api/pending-back-to';
import { useAutoHideChrome } from '#/hooks/use-auto-hide-chrome';

export type RouterContext = {
  queryClient: QueryClient;
};

export const Route = createRootRouteWithContext<RouterContext>()({
  // The fallback title, for a route that declares no `head` of its own. Child
  // matches override it, the deepest one winning.
  head: () => ({ meta: [{ title: t('app.name') }] }),
  component: RootComponent,
});

function RootComponent() {
  // Here rather than in the header itself: what it hides is the whole top
  // chrome, the home's toolbar included, and the root is the one place that
  // sees every screen. The pathname brings it back on each new one.
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  useAutoHideChrome(pathname);
  // Once, on the first render after a sign-in that left the site. Here because
  // the shell is the one component every landing address renders under, and
  // which one that is was decided by Better Auth rather than by us.
  useRestoreBackTo();

  // A column that always fills the viewport, so a page can claim the space left
  // under the header — the fallback screens center themselves in it.
  //
  // `dvh` rather than `vh`, and it is the studio that pays for the difference:
  // that screen sizes itself in `dvh` so it fits without scrolling, and a column
  // measured in `vh` around it is taller than the phone by whatever the URL bar
  // takes — a page that scrolls by exactly that much, over a screen built not to.
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Writes the matched routes' `head` into the document head. */}
      <HeadContent />
      <AppHeader />
      <Outlet />
      {/* Mounted here and nowhere else, for the reason the notification stream
          is mounted in the header: the shell renders on every page, so one
          call covers all of them. It draws nothing for anybody but a guest. */}
      <GuestNotice />
      <TanStackDevtools
        config={{
          position: 'bottom-right',
        }}
        plugins={[
          {
            name: 'TanStack Router',
            render: <TanStackRouterDevtoolsPanel />,
          },
        ]}
      />
    </div>
  );
}
