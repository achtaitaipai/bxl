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
  spriteSearchInput,
  spriteSeedInput,
  spriteSortInput,
} from '@repo/contract/sprite';
import type { SpriteCategory, SpriteSort } from '@repo/contract/sprite';
import { z } from 'zod';

import { CHROME_BAR_CLASS } from '#/app/chrome';
import {
  spriteListQueryOptions,
  useSpriteListQuery,
} from '#/features/sprite/api/get-sprites';
import { SpriteGrid } from '#/features/sprite/components/sprite-grid';
import { SpriteGridSize } from '#/features/sprite/components/sprite-grid-size';
import { SpriteSearch } from '#/features/sprite/components/sprite-search';
import { CATEGORY_KEYS, SORT_KEYS } from '#/features/sprite/constants';
import {
  DEFAULT_SPRITE_TILE_SIZE,
  SPRITE_TILE_SIZES,
} from '#/features/sprite/tile-size';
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
  // How big the grid draws its sprites. In the address like the rest, and for a
  // reason of its own: it is what the page *looks* like, so a link handed to
  // someone else opens the way the reader left it. The only one of these the
  // server never sees — hence a schema built here from the web's own vocabulary
  // rather than from `@repo/contract`.
  size: z.enum(SPRITE_TILE_SIZES).optional().catch(undefined),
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
  const { category, q, sort, seed, size } = Route.useSearch();
  const { t } = useTranslations();
  const navigate = Route.useNavigate();
  const query = useSpriteListQuery({ category, q, sort, seed });

  const sprites = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <main className="w-full">
      {/* The page's own heading. Nothing shows it — the toolbar under it says
          what the grid is narrowed to, and a title repeating « tous les
          sprites » over a wall of drawings only pushed them down — but the
          document still needs to say what it is. */}
      <h1 className="sr-only">{t('home.title')}</h1>

      {/*
        The strip of utilities, pinned under the header rather than scrolling
        away above the grid: the feed is unbounded, and a filter left behind on
        the first screen is a filter nobody halfway down the page can reach.

        Four of them, laid out two ways. Below `lg` it is a grid of two rows —
        what stretches on the left, what has its own width on the right: the
        search field over the two selects, the size control over the « draw »
        button. A grid rather than a wrapping row, because a row only breaks
        where its items refuse to shrink any further, and four controls that can
        all shrink land on one unreadable line.

        From `lg` the four of them fit side by side and it becomes exactly that,
        one row. The order changes with it: the size control sits beside the
        « draw » button on a narrow screen, and at the end of the strip once
        there is a strip.

        Its height is `--app-toolbar` — two rows' worth, then one — rather than a
        class of its own: the grid under it snaps, and the scroll padding that
        keeps a snapped row clear of this strip has to read the same number. See
        `src/styles.css`.
      */}
      {/* It leaves with the header rather than after it, which is what makes the
          two read as one bar — see `CHROME_BAR_CLASS`. */}
      <div
        data-app-chrome
        className={`sticky top-[var(--app-header)] z-20 grid h-[var(--app-toolbar)] grid-cols-[1fr_auto] content-center items-center gap-x-3 gap-y-2 border-b border-border bg-background px-4 sm:px-8 lg:flex ${CHROME_BAR_CLASS}`}
      >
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
          className="order-1 min-w-0 lg:min-w-36 lg:flex-1"
        />

        {/* Two controls on one line, and a line that has to hold the « draw »
            button too: each select takes an equal share of what is left on a
            narrow screen, and from `lg` the pair takes its own width and the
            search field absorbs the rest — the one control that reads fine at
            any size. */}
        <div className="order-3 flex min-w-0 items-center gap-2 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase lg:order-2 lg:flex-none">
          {/* The word beside each select, once there is room for it on top of
              the controls themselves — every select is named for a screen reader
              whether or not it is showing. */}
          <span aria-hidden className="hidden xl:inline">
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
            className="min-w-0 flex-1 font-sans tracking-normal normal-case lg:w-auto lg:min-w-40 lg:flex-none"
          >
            <option value="">{t('home.filterAll')}</option>
            {SPRITE_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {t(CATEGORY_KEYS[value])}
              </option>
            ))}
          </Select>

          <span aria-hidden className="hidden xl:inline">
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
                  // dropped on the way out — no other sort reads it.
                  seed: value === 'random' ? drawSeed() : undefined,
                }),
              });
            }}
            className="min-w-0 flex-1 font-sans tracking-normal normal-case lg:w-auto lg:min-w-36 lg:flex-none"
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

        {/* It changes how the page is read rather than what it holds, so it sits
            apart from the filter and the ordering — over the « draw » button on a
            phone, at the end of the strip once there is one. Offered at every
            width, narrow ones included: the three grid steps mean three columns,
            two and one there, and the fourth stands a sprite on a row of its
            own — which is the range that matters on a phone. */}
        <SpriteGridSize
          value={size ?? DEFAULT_SPRITE_TILE_SIZE}
          onChange={(next) => {
            void navigate({
              search: (previous) => ({
                ...previous,
                // The default is what an address that says nothing means, so it
                // is written by leaving it out — as with the ordering.
                size: next === DEFAULT_SPRITE_TILE_SIZE ? undefined : next,
              }),
              // The grid is not refetched by this, only redrawn: `loaderDeps`
              // leaves `size` out. Replacing rather than stacking keeps a reader
              // who tried every step one press of « back » from the page they
              // arrived on.
              replace: true,
              // And it must not be a departure either. The size is in the
              // address and scroll positions are kept by address — see
              // `getScrollRestorationKey` — so changing a step lands on a key
              // nothing was ever scrolled at, and the reader is taken back to
              // the top of a feed they were halfway down.
              resetScroll: false,
            });
          }}
          className="order-2 shrink-0 justify-self-end lg:order-3"
        />

        {/* Shown signed in or not, and at the same place either way: drawing is
            what the page invites to, and the guard on `/sprites/new` turns a
            signed-out click into the sign-in page — which offers « continuer en
            invité » — rather than into a button that was never there. */}
        <Button size="sm" className="order-4 shrink-0" asChild>
          <Link to="/sprites/new">{t('header.newSprite')}</Link>
        </Button>
      </div>

      {/* The gutters are the route's, as on the fiche — so the grid's own line
          of « aucun sprite » lands where the drawings it is standing in for
          would have. */}
      {/* The vertical gutter is the token rather than a pair of classes: the
          scroll padding has to add it to the pinned strip to know where a row
          comes to rest. See `src/styles.css`. */}
      <div className="px-4 py-[var(--app-gutter)] sm:px-8">
        <SpriteGrid
          sprites={sprites}
          size={size ?? DEFAULT_SPRITE_TILE_SIZE}
          isPending={query.isPending}
          error={query.error}
          // A feed narrowed to nothing by a search says which search, so the
          // reader can tell « rien sous ce mot » from « rien du tout ».
          emptyMessage={
            q ? t('home.searchEmpty', { query: q }) : t('home.empty')
          }
          hasNextPage={query.hasNextPage}
          isFetchingNextPage={query.isFetchingNextPage}
          fetchNextPage={query.fetchNextPage}
        />
      </div>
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
