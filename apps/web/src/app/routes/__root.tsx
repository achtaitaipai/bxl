import type { QueryClient } from '@tanstack/react-query';
import {
  HeadContent,
  Outlet,
  createRootRouteWithContext,
  useRouterState,
} from '@tanstack/react-router';
import { env } from '@repo/env/web';
import { t } from '@repo/i18n';

import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools';
import { TanStackDevtools } from '@tanstack/react-devtools';

import { AppHeader } from '#/app/components/app-header';
import { GuestNotice } from '#/app/components/guest-notice';
import { useRestoreBackTo } from '#/features/auth/api/pending-back-to';
import { useRecordReferral } from '#/features/stats/api/record-referral';
import { useRecordVisit } from '#/features/stats/api/record-visit';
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

/**
 * The address this page is the one copy of.
 *
 * Rendered rather than written into `index.html`, and that is the whole point:
 * there is one document behind every address here, so a canonical baked into it
 * would name the home page on every route — telling a search engine that every
 * sprite and every profile is a duplicate of it, which is worse than saying
 * nothing. React hoists this `<link>` into the head and swaps it as the
 * location changes.
 *
 * Only a search engine reads `canonical`, and search engines run the bundle.
 * The crawlers that do not — the ones that unfurl a pasted link — read `og:url`
 * instead, which is in the bytes: the site's own in `index.html`, and the
 * sprite's own from the server, for the addresses a proxy sends there.
 *
 * The pathname without the search, deliberately: the feed's filters, its sort
 * and its shuffle seed put the same drawings behind a dozen addresses, and
 * pointing all of them at the bare route is what a canonical is for.
 */
function CanonicalLink() {
  const href = useRouterState({
    select: (state) =>
      new URL(state.location.pathname, env.PUBLIC_WEB_URL).href,
  });

  return <link rel="canonical" href={href} />;
}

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
  // Here for the reason the two above are: whatever address a visit lands on,
  // it lands under the shell. The hook asks at most once a day per browser.
  useRecordVisit();
  useRecordReferral();

  // A column that always fills the viewport, so a page can claim the space left
  // under the header — the fallback screens center themselves in it.
  //
  // `dvh` rather than `vh`, and it is the studio that pays for the difference:
  // that screen sizes itself in `dvh` so it fits without scrolling, and a column
  // measured in `vh` around it is taller than the phone by whatever the URL bar
  // takes — a page that scrolls by exactly that much, over a screen built not to.
  //
  // No background of its own: the body has the same one, and painting it again
  // here would hide what `FestiveScreensaver` slips under the page.
  return (
    <div className="flex min-h-dvh flex-col text-foreground">
      {/* Writes the matched routes' `head` into the document head. */}
      <HeadContent />
      <CanonicalLink />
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
