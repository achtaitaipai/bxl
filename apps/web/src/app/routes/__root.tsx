import type { QueryClient } from '@tanstack/react-query';
import {
  HeadContent,
  Outlet,
  createRootRouteWithContext,
} from '@tanstack/react-router';
import { t } from '@repo/i18n';

import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools';
import { TanStackDevtools } from '@tanstack/react-devtools';

import { AppHeader } from '#/app/components/app-header';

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
  // A column that always fills the viewport, so a page can claim the space left
  // under the header — the fallback screens center themselves in it.
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Writes the matched routes' `head` into the document head. */}
      <HeadContent />
      <AppHeader />
      <Outlet />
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
