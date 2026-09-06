import { createFileRoute } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import { DEFAULT_PROFILE_TAB, PROFILE_TABS } from '@repo/contract/profile';
import { USER_ROLE_MODERATOR } from '@repo/contract/moderation';
import { UnderlineTab } from '@repo/ui';
import { z } from 'zod';

import { CHROME_BAR_CLASS } from '#/app/chrome';
import { ProfileMenu } from '#/app/components/profile-menu';
import { useEnsureSession } from '#/features/auth/api/ensure-session';
import { useSession } from '#/features/auth/api/session';
import {
  profileLikesQueryOptions,
  profileQueryOptions,
  profileSpritesQueryOptions,
  useProfileLikesQuery,
  useProfileQuery,
  useProfileSpritesQuery,
} from '#/features/profile/api/get-profile';
import { ProfileHeader } from '#/features/profile/components/profile-header';
import { ReportsDialog } from '#/features/report/components/reports-dialog';
import { SpriteGrid } from '#/features/sprite/components/sprite-grid';
import type { SpriteTileSize } from '#/features/sprite/tile-size';
import { apiErrorMessage } from '#/utils/api-error';
import { pageTitle } from '#/utils/document-title';

/**
 * The tab lives in the URL, like the home feed's own controls and for the same
 * reasons: a link handed to someone opens the way the reader left it, and a
 * reload does not undo a choice.
 */
const searchInput = z.object({
  // `PROFILE_TABS` rather than `profileTabInput`, whose `.default()` would write
  // `?tab=sprites` into every address the moment the route validates one. The
  // default tab is what an address that says nothing means, and the component
  // reads it as such — the same call the home feed makes about its ordering.
  tab: z.enum(PROFILE_TABS).optional().catch(undefined),
});

/**
 * One size, and no control to change it — unlike the home feed.
 *
 * The last step, one sprite per row, snaps the document, and this page opens on
 * something the home feed does not have above its grid: the author's header. A
 * mandatory snap has no rest position over it, so the scroller pulls the first
 * row up the moment the reader stops, and the page cannot be held at the top.
 * `large` reads a gallery as a gallery and leaves the header where it belongs.
 */
const PROFILE_TILE_SIZE: SpriteTileSize = 'large';

export const Route = createFileRoute('/u/$handle')({
  validateSearch: searchInput,
  // Keyed on the tab so switching prefetches the list it is switching to. The
  // profile itself is not in the deps — it is the same person either way.
  loaderDeps: ({ search: { tab } }) => ({ tab }),
  loader: ({ context: { queryClient }, params, deps }) => {
    void queryClient.prefetchQuery(profileQueryOptions(params.handle));
    void queryClient.prefetchInfiniteQuery(
      deps.tab === 'likes'
        ? profileLikesQueryOptions(params.handle)
        : profileSpritesQueryOptions(params.handle),
    );
  },
  head: ({ params }) => ({
    // The handle rather than the name: the loader has not resolved when this
    // runs, and the address is the one thing the route already knows.
    meta: pageTitle(t('profile.title', { name: params.handle })),
  }),
  component: Profile,
});

function Profile() {
  const { handle } = Route.useParams();
  const { tab = DEFAULT_PROFILE_TAB } = Route.useSearch();
  const { t } = useTranslations();
  // The one thing this route reads the session for, and it reads it here rather
  // than in `ProfileHeader` for the reason the whole app keeps: `features/` does
  // not touch the session. Whether the reader is looking at *themselves* still
  // comes from the server as `profile.isMe` — that answer needs a handle the
  // session deliberately does not carry.
  const { data: session } = useSession();
  const isModerator = session?.user.role === USER_ROLE_MODERATOR;
  // Reporting opens a session for a reader who has none, so this route needs it
  // now — the fiche has needed it for the like button all along. Read here
  // because `features/auth` is the shell's alone to read.
  const { ensure } = useEnsureSession();

  const profile = useProfileQuery(handle);

  // One list at a time, the one the address names — see the hooks' own note.
  const sprites = useProfileSpritesQuery(handle, tab === 'sprites');
  const likes = useProfileLikesQuery(handle, tab === 'likes');
  const list = tab === 'likes' ? likes : sprites;

  const items = list.data?.pages.flatMap((page) => page.items) ?? [];

  if (profile.error) {
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-16">
        <p role="alert" className="text-center text-sm text-muted-foreground">
          {apiErrorMessage(t, profile.error)}
        </p>
      </main>
    );
  }

  return (
    <main className="w-full">
      <div className="border-b border-border px-4 py-8 sm:px-8">
        <div className="mx-auto w-full max-w-5xl">
          {profile.data ? (
            <ProfileHeader
              profile={profile.data}
              menu={
                <ProfileMenu
                  profile={profile.data}
                  // Off the session rather than asked for, so it costs no
                  // request — and up to five minutes stale, `session.cookieCache`
                  // being what answers it. A freshly promoted moderator sees the
                  // item after a reload; the server would refuse the mutation
                  // anyway if they were not one.
                  canModerate={isModerator}
                  // Nothing to tell a moderator about one's own account, and the
                  // server refuses it anyway — this is the affordance, not the
                  // rule.
                  canReport={!profile.data.isMe}
                  ensureSession={ensure}
                />
              }
              reportCount={
                isModerator ? (
                  <ReportsDialog
                    target={{ kind: 'user', handle: profile.data.handle }}
                  />
                ) : undefined
              }
            />
          ) : (
            // A block of the header's own height rather than a spinner: the tabs
            // under it must not jump up the page and back down.
            <div className="h-24" aria-hidden />
          )}
        </div>
      </div>

      {/* No strip of one's own drawings above the tabs any more: a drawing set
          aside is one of this author's drawings, so it is in the gallery with
          the rest, dimmed — see `SpriteTile`. The server puts it there for its
          author alone, which is what makes the first tab the same list for
          everyone and a longer one for the person whose page it is. */}

      {/* It leaves with the header rather than staying behind it, which is what
          makes the two read as one bar — see `CHROME_BAR_CLASS`. Without it the
          strip stays pinned an `--app-header` below the top edge and the gallery
          scrolls through the gap the header left. */}
      <div
        data-app-chrome
        className={`sticky top-[var(--app-header)] z-20 flex h-[var(--app-toolbar)] items-center border-b border-border bg-background px-4 sm:px-8 ${CHROME_BAR_CLASS}`}
      >
        {/* Two tabs, as links: each is an address, so both are hoverable,
            openable in a tab and preloaded like every other link on the site.
            `role="tablist"` would promise arrow-key navigation between panels
            that are really two pages. */}
        <nav aria-label={t('profile.title', { name: handle })}>
          <ul className="flex items-center gap-1">
            <TabLink
              tab="sprites"
              current={tab}
              label={t('profile.tabSprites')}
            />
            <TabLink tab="likes" current={tab} label={t('profile.tabLikes')} />
          </ul>
        </nav>
      </div>

      <div className="px-4 py-[var(--app-gutter)] sm:px-8">
        <SpriteGrid
          sprites={items}
          size={PROFILE_TILE_SIZE}
          isPending={list.isPending}
          error={list.error}
          emptyMessage={
            tab === 'likes'
              ? t('profile.likesEmpty')
              : t('profile.spritesEmpty')
          }
          hasNextPage={list.hasNextPage}
          isFetchingNextPage={list.isFetchingNextPage}
          fetchNextPage={list.fetchNextPage}
          // The same `ensure` the menu's report dialog is handed: one session
          // opener for the page, which is what makes it the route's.
          ensureSession={ensure}
        />
      </div>
    </main>
  );
}

function TabLink({
  tab,
  current,
  label,
}: {
  tab: 'sprites' | 'likes';
  current: string;
  label: string;
}) {
  const selected = current === tab;

  return (
    <li>
      <UnderlineTab voice="mono" current={selected} asChild>
        <Route.Link
          // The default tab is what an address that says nothing means, so it
          // is written by leaving it out — as the home feed does with its
          // ordering.
          search={(previous) => ({
            ...previous,
            tab: tab === 'sprites' ? undefined : tab,
          })}
          aria-current={selected ? 'page' : undefined}
        >
          {label}
        </Route.Link>
      </UnderlineTab>
    </li>
  );
}
