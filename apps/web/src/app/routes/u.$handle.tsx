import { Link, createFileRoute } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import { DEFAULT_PROFILE_TAB, PROFILE_TABS } from '@repo/contract/profile';
import { Button, cn } from '@repo/ui';
import { z } from 'zod';

import {
  profileLikesQueryOptions,
  profileQueryOptions,
  profileSpritesQueryOptions,
  useProfileDraftsQuery,
  useProfileLikesQuery,
  useProfileQuery,
  useProfileSpritesQuery,
} from '#/features/profile/api/get-profile';
import { ProfileHeader } from '#/features/profile/components/profile-header';
import { SpriteGrid } from '#/features/sprite/components/sprite-grid';
import { SpriteGridSize } from '#/features/sprite/components/sprite-grid-size';
import { SpriteList } from '#/features/sprite/components/sprite-list';
import { MySpriteActions } from '#/features/sprite/components/my-sprite-actions';
import { LicenseNotice } from '#/features/sprite/components/license-notice';
import {
  DEFAULT_SPRITE_TILE_SIZE,
  SPRITE_TILE_SIZES,
} from '#/features/sprite/tile-size';
import { apiErrorMessage } from '#/utils/api-error';
import { pageTitle } from '#/utils/document-title';

/**
 * The tab and the tile size live in the URL, like the home feed's own controls
 * and for the same reasons: a link handed to someone opens the way the reader
 * left it, and a reload does not undo a choice.
 */
const searchInput = z.object({
  // `PROFILE_TABS` rather than `profileTabInput`, whose `.default()` would write
  // `?tab=sprites` into every address the moment the route validates one. The
  // default tab is what an address that says nothing means, and the component
  // reads it as such — the same call the home feed makes about its ordering.
  tab: z.enum(PROFILE_TABS).optional().catch(undefined),
  size: z.enum(SPRITE_TILE_SIZES).optional().catch(undefined),
});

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
  const { tab = DEFAULT_PROFILE_TAB, size } = Route.useSearch();
  const { t } = useTranslations();
  const navigate = Route.useNavigate();

  const profile = useProfileQuery(handle);

  // One list at a time, the one the address names — see the hooks' own note.
  const sprites = useProfileSpritesQuery(handle, tab === 'sprites');
  const likes = useProfileLikesQuery(handle, tab === 'likes');
  const list = tab === 'likes' ? likes : sprites;

  // Only ever asked for on one's own page, and only when there is something to
  // ask for: the count comes down with the profile, so the strip below costs a
  // request exactly when it has rows to show.
  const drafts = useProfileDraftsQuery(Boolean(profile.data?.draftCount));

  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const draftItems = drafts.data?.pages.flatMap((page) => page.items) ?? [];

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
            <ProfileHeader profile={profile.data} />
          ) : (
            // A block of the header's own height rather than a spinner: the tabs
            // under it must not jump up the page and back down.
            <div className="h-24" aria-hidden />
          )}
        </div>
      </div>

      {/* The reader's own drawings, set aside — above the tabs rather than
          inside them, because this strip is not a tab: nobody else can see it,
          and it is the one part of the page that is a workspace rather than a
          gallery. It is what « mes sprites » was for. */}
      {profile.data?.isMe && draftItems.length > 0 && (
        <section className="border-b border-border bg-surface px-4 py-6 sm:px-8">
          <div className="mx-auto w-full max-w-2xl">
            <h2 className="text-lg font-semibold">
              {t('profile.draftsTitle')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t('profile.draftsSubtitle')}
            </p>
            <div className="mt-2">
              {/* « Publier » is the one control here that releases a drawing,
                  and every row of this strip has one. */}
              <LicenseNotice message={t('mySprites.licenseNotice')} />
            </div>
            <div className="mt-6">
              <SpriteList
                sprites={draftItems}
                // Nothing to read: this strip only renders on one's own page.
                isSignedIn
                isPending={drafts.isPending}
                error={drafts.error}
                emptyMessage={t('mySprites.empty')}
                hasNextPage={drafts.hasNextPage}
                isFetchingNextPage={drafts.isFetchingNextPage}
                fetchNextPage={drafts.fetchNextPage}
                renderActions={(sprite) => (
                  <MySpriteActions
                    spriteId={sprite.id}
                    status={sprite.status}
                  />
                )}
              />
            </div>
          </div>
        </section>
      )}

      <div className="sticky top-[var(--app-header)] z-20 flex h-[var(--app-toolbar)] items-center justify-between gap-4 border-b border-border bg-background px-4 sm:px-8">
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

        <div className="flex shrink-0 items-center gap-2">
          <SpriteGridSize
            value={size ?? DEFAULT_SPRITE_TILE_SIZE}
            onChange={(next) => {
              void navigate({
                search: (previous) => ({
                  ...previous,
                  size: next === DEFAULT_SPRITE_TILE_SIZE ? undefined : next,
                }),
                // Redrawn rather than refetched, replacing rather than stacking,
                // and staying where the reader was — see the same control on the
                // home feed for all three.
                replace: true,
                resetScroll: false,
              });
            }}
          />

          {/* Only on one's own page, and this is where « mes sprites » kept it:
              a new account lands here with an empty gallery, and without this
              the only invitation to draw is on the home feed it just left. */}
          {profile.data?.isMe && (
            <Button size="sm" asChild>
              <Link to="/sprites/new">{t('header.newSprite')}</Link>
            </Button>
          )}
        </div>
      </div>

      <div className="px-4 py-[var(--app-gutter)] sm:px-8">
        <SpriteGrid
          sprites={items}
          size={size ?? DEFAULT_SPRITE_TILE_SIZE}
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
      <Route.Link
        // The default tab is what an address that says nothing means, so it is
        // written by leaving it out — as the home feed does with its ordering.
        search={(previous) => ({
          ...previous,
          tab: tab === 'sprites' ? undefined : tab,
        })}
        aria-current={selected ? 'page' : undefined}
        className={cn(
          'block border-b-2 px-3 py-2 font-mono text-label tracking-[0.16em] uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring',
          selected
            ? 'border-foreground text-foreground'
            : 'border-transparent text-muted-foreground hover:text-foreground',
        )}
      >
        {label}
      </Route.Link>
    </li>
  );
}
