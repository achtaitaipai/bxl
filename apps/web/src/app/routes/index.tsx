import { useEffect, useRef } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import { Button, Select } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import {
  DEFAULT_SPRITE_SORT,
  SPRITE_CATEGORIES,
  SPRITE_SEED_MAX,
  SPRITE_SORTS,
  spriteCategoryInput,
  spriteId,
  spriteSearchInput,
  spriteSeedInput,
  spriteSortInput,
} from '@repo/contract/sprite';
import type { SpriteCategory, SpriteSort } from '@repo/contract/sprite';
import { z } from 'zod';

import { useSession } from '#/features/auth/api/session';
import {
  spriteListQueryOptions,
  useSpriteListQuery,
} from '#/features/sprite/api/get-sprites';
import { useToggleSpriteLike } from '#/features/sprite/api/like-sprite';
import { SpriteGallery } from '#/features/sprite/components/sprite-gallery';
import { SpriteSearch } from '#/features/sprite/components/sprite-search';
import { CATEGORY_KEYS, SORT_KEYS } from '#/features/sprite/constants';
import { pageTitle } from '#/utils/document-title';

// The filter and the ordering live in the URL, so they survive a reload and can
// be shared — which also means anyone can type anything into them. A schema
// rather than a hand-written guard: a plain `validateSearch` function keeps
// whatever the URL held, while parsing drops the keys the route does not
// declare. `.catch` makes an unknown value fall back to the default instead of
// throwing; the server still rejects one outright, this only spares the
// round-trip.
const searchInput = z.object({
  category: spriteCategoryInput.optional().catch(undefined),
  // What the search field is narrowed by, in the URL for the same reasons the
  // filter is — a search worth doing is worth sharing, and worth surviving a
  // reload. The field itself is a debounce behind it; see `SpriteSearch`.
  q: spriteSearchInput.optional().catch(undefined),
  sort: spriteSortInput.optional().catch(undefined),
  // Which shuffle « au hasard » is showing. It is in the URL for the same
  // reason the sort is, and for one more: the feed is paginated, and a seed
  // redrawn between two pages would deal the reader the same sprite twice.
  seed: spriteSeedInput.optional().catch(undefined),
  // A like clicked while signed out, carried through `/sign-in?redirect=` and
  // pushed on return — see the effect in `Home`. Validated as an id so a
  // forged value falls away here rather than reaching the server.
  like: spriteId.optional().catch(undefined),
});

export const Route = createFileRoute('/')({
  validateSearch: searchInput,
  // The loader is keyed on the feed, so switching category or ordering re-runs
  // it rather than serving the previous one's warm entry.
  loaderDeps: ({ search: { category, q, sort, seed } }) => ({
    category,
    q,
    sort,
    seed,
  }),
  loader: ({ context: { queryClient }, deps }) => {
    void queryClient.prefetchInfiniteQuery(spriteListQueryOptions(deps));
  },
  head: () => ({ meta: pageTitle(t('home.title')) }),
  component: Home,
});

function Home() {
  const { category, q, sort, seed, like } = Route.useSearch();
  const { t } = useTranslations();
  const navigate = Route.useNavigate();
  // The shell reads the session; `features/sprite` is not allowed to.
  const { data: session } = useSession();
  const query = useSpriteListQuery({ category, q, sort, seed });
  const toggle = useToggleSpriteLike();

  // The like the visitor clicked before signing in, pushed now that they can.
  // Gated on `session`: right after sign-in the cache still holds the signed-out
  // answer until its refetch lands, so the effect simply waits for it — and a
  // visitor who arrives with the marker but never signs in pushes nothing.
  const replayed = useRef(false);
  useEffect(() => {
    if (!like || !session || replayed.current) return;
    // Once only: the mutation object changes identity every render, and the
    // effect must not push again on the re-render its own mutation causes.
    replayed.current = true;
    toggle.mutate({ id: like, liked: true });
    // The marker is consumed — a reload, or the URL passed around, must not
    // re-like. `replace` keeps the back button on the page, not the marker.
    void navigate({
      search: (previous) => ({ ...previous, like: undefined }),
      replace: true,
    });
  }, [like, session, toggle, navigate]);

  const sprites = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <main className="w-full">
      {/* The page's own heading. Nothing shows it — every screen is one sprite,
          and its title is the display line — but the document still needs to
          say what it is. */}
      <h1 className="sr-only">{t('home.title')}</h1>

      {/* The filter bar the feed used to carry above the cards has nowhere to
          sit once a sprite takes the whole screen, so it becomes a strip of
          utilities pinned under the header — one line, everything it had. */}
      <div className="sticky top-[var(--app-header)] z-20 flex h-[var(--app-toolbar)] flex-wrap content-center items-center gap-x-3 gap-y-2 border-b border-border bg-background px-4 sm:flex-nowrap sm:px-8">
        {/* First, and on a line of its own until there is room for it beside
            the rest — three controls and a button do not fit on 375px. The
            toolbar's own height follows, `--app-toolbar` being where every
            other measurement of this page comes from. */}
        <SpriteSearch
          value={q ?? ''}
          onSearch={(next) => {
            void navigate({
              // Merged like the others, and replacing rather than stacking: the
              // field writes here every time it settles, and a search typed one
              // letter at a time must not cost as many trips back.
              search: (previous) => ({ ...previous, q: next }),
              replace: true,
            });
          }}
          className="w-full sm:w-auto sm:min-w-36 sm:flex-1"
        />

        {/* Two controls on one line, and a line that has to hold the « draw »
            button too: each select takes an equal share of what is left on a
            narrow screen, and its own width from there on. */}
        <div className="flex min-w-0 flex-1 items-center gap-2 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
          <span aria-hidden className="hidden sm:inline">
            {t('home.filterLabel')}
          </span>
          <Select
            // Named here rather than by the label beside it, which is hidden on
            // a narrow screen — the control keeps its name at every width.
            aria-label={t('home.filterLabel')}
            size="sm"
            value={category ?? ''}
            onChange={(event) => {
              const value = event.currentTarget.value;

              void navigate({
                // Merged into what is already there rather than replacing it:
                // the ordering is a separate choice and survives this one. An
                // absent key clears the filter, rather than encoding `category=`.
                search: (previous) => ({
                  ...previous,
                  category: value ? (value as SpriteCategory) : undefined,
                }),
              });
            }}
            className="min-w-0 flex-1 font-sans tracking-normal normal-case sm:w-auto sm:min-w-40 sm:flex-none"
          >
            <option value="">{t('home.filterAll')}</option>
            {SPRITE_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {t(CATEGORY_KEYS[value])}
              </option>
            ))}
          </Select>

          <span aria-hidden className="hidden sm:inline">
            {t('home.sortLabel')}
          </span>
          <Select
            aria-label={t('home.sortLabel')}
            size="sm"
            value={sort ?? DEFAULT_SPRITE_SORT}
            onChange={(event) => {
              const value = event.currentTarget.value as SpriteSort;

              void navigate({
                search: (previous) => ({
                  ...previous,
                  // The default ordering is what an address that says nothing
                  // means, so it is written by leaving it out.
                  sort: value === DEFAULT_SPRITE_SORT ? undefined : value,
                  // A shuffle is drawn on the way into « au hasard », and
                  // dropped on the way out — it means nothing to the other two.
                  seed: value === 'random' ? drawSeed() : undefined,
                }),
              });
            }}
            className="min-w-0 flex-1 font-sans tracking-normal normal-case sm:w-auto sm:min-w-36 sm:flex-none"
          >
            {SPRITE_SORTS.map((value) => (
              <option key={value} value={value}>
                {t(SORT_KEYS[value])}
              </option>
            ))}
          </Select>

          {/* Re-picking the option already picked fires no `change`, so without
              this the reader is held to the one shuffle they were dealt until
              they leave « au hasard » and come back. */}
          {sort === 'random' && (
            <Button
              variant="outline"
              size="sm"
              aria-label={t('home.reshuffle')}
              title={t('home.reshuffle')}
              className="shrink-0 px-2"
              onClick={() => {
                void navigate({
                  search: (previous) => ({ ...previous, seed: drawSeed() }),
                });
              }}
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
                className="size-4"
              >
                <path d="M3 7h4l10 10h4M17 7h4M3 17h4l3-3M17 17h4" />
                <path d="M18 4l3 3-3 3M18 14l3 3-3 3" />
              </svg>
            </Button>
          )}
        </div>

        {/* Shown signed in or not, and at the same place either way: drawing is
            what the page invites to, and the guard on `/sprites/new` turns a
            signed-out click into the sign-in page — which offers « continuer en
            invité » — rather than into a button that was never there. */}
        <Button size="sm" className="shrink-0" asChild>
          <Link to="/sprites/new">{t('header.newSprite')}</Link>
        </Button>
      </div>

      <SpriteGallery
        sprites={sprites}
        isSignedIn={Boolean(session)}
        isPending={query.isPending}
        error={query.error}
        // A feed narrowed to nothing by a search says which search, so the
        // reader can tell « rien sous ce mot » from « rien du tout ».
        emptyMessage={q ? t('home.searchEmpty', { query: q }) : t('home.empty')}
        hasNextPage={query.hasNextPage}
        isFetchingNextPage={query.isFetchingNextPage}
        fetchNextPage={query.fetchNextPage}
      />
    </main>
  );
}

/**
 * One shuffle, drawn when the reader asks for « au hasard ».
 *
 * Here rather than in a schema: `@repo/contract` owns the bound a seed has to
 * fall inside, and this is the only place that draws one.
 */
const drawSeed = () => 1 + Math.floor(Math.random() * SPRITE_SEED_MAX);
