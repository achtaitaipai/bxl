import { createFileRoute } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import {
  DEFAULT_SPRITE_SORT,
  SPRITE_SEED_MAX,
  spriteCategoryInput,
  spriteSearchInput,
  spriteSeedInput,
  spriteSortInput,
} from '@repo/contract/sprite';
import { z } from 'zod';

import { CHROME_BAR_CLASS } from '#/app/chrome';
import { useEnsureSession } from '#/features/auth/api/ensure-session';
import {
  spriteCountQueryOptions,
  useSpriteCountQuery,
} from '#/features/sprite/api/count-sprites';
import {
  spriteListQueryOptions,
  useSpriteListQuery,
} from '#/features/sprite/api/get-sprites';
import { SpriteFeedBar } from '#/features/sprite/components/sprite-feed-bar';
import { SpriteGrid } from '#/features/sprite/components/sprite-grid';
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
  // reload. Written only once the reader validates; see `SpriteSearchDialog`.
  q: spriteSearchInput.optional().catch(undefined),
  sort: spriteSortInput.optional().catch(undefined),
  // Which shuffle « at random » is showing. It is in the URL for the same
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
    // The number the line above the grid opens on. Warmed here like the feed
    // itself, or the sentence would arrive one word short and fill in a moment
    // later. It is keyed on less than the feed is — the ordering does not change
    // how many there are — so switching sort finds this entry already there.
    void queryClient.prefetchQuery(
      spriteCountQueryOptions({ category: deps.category, q: deps.q }),
    );
  },
  head: () => ({ meta: pageTitle(t('home.title')) }),
  component: Home,
});

function Home() {
  const { category, q, sort, seed, size } = Route.useSearch();
  const { t } = useTranslations();
  const navigate = Route.useNavigate();
  // For the grid's double-tap, which opens a session for a reader who has none
  // — the feed is the one screen where a vote can be cast without ever leaving
  // it. Read here because `features/auth` is the shell's alone to read.
  const { ensure: ensureSession } = useEnsureSession();
  const query = useSpriteListQuery({ category, q, sort, seed });
  const count = useSpriteCountQuery({ category, q });

  const sprites = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <main className="w-full">
      {/* The page's own heading. Nothing shows it — the line under it says what
          the grid is narrowed to, and a title repeating « every sprite »
          over a wall of drawings only pushed them down — but the document still
          needs to say what it is. */}
      <h1 className="sr-only">{t('home.title')}</h1>

      {/*
        The line of state, pinned under the header rather than scrolling away
        above the grid: the feed is unbounded, and a filter left behind on the
        first screen is a filter nobody halfway down the page can reach.

        Its height is `--app-toolbar` — one row, at every width — rather than a
        class of its own: the grid under it snaps, and the scroll padding that
        keeps a snapped row clear of it has to read the same number. See
        `src/styles.css`.

        It leaves with the header rather than after it, which is what makes the
        two read as one bar — see `CHROME_BAR_CLASS`.
      */}
      <div
        data-app-chrome
        className={`sticky top-[var(--app-header)] z-20 bg-background ${CHROME_BAR_CLASS}`}
      >
        <SpriteFeedBar
          category={category}
          q={q}
          // The bar is told what the feed *is*, not what the address says: a
          // sentence cannot print « nothing », and the ordering an empty address
          // means is the default one.
          sort={sort ?? DEFAULT_SPRITE_SORT}
          size={size ?? DEFAULT_SPRITE_TILE_SIZE}
          total={count.data?.total}
          onCategoryChange={(next) => {
            void navigate({
              // Merged into what is already there rather than replacing it: the
              // ordering is a separate choice and survives this one. An absent
              // key clears the filter, rather than encoding `category=`.
              search: (previous) => ({ ...previous, category: next }),
            });
          }}
          onSearch={(next) => {
            void navigate({
              // Merged like the others, and stacking like them too: this is
              // written once per search now — the dialog holds what is being
              // typed and only commits when the reader validates — so an entry
              // per query is an entry per decision, and « back » leaves a search
              // for the feed it was run against.
              search: (previous) => ({ ...previous, q: next }),
            });
          }}
          onSortChange={(next) => {
            void navigate({
              search: (previous) => ({
                ...previous,
                // The default ordering is what an address that says nothing
                // means, so it is written by leaving it out.
                sort: next === DEFAULT_SPRITE_SORT ? undefined : next,
                // A shuffle is drawn on the way into « at random », and dropped
                // on the way out — no other sort reads it.
                seed: next === 'random' ? drawSeed() : undefined,
              }),
            });
          }}
          onReshuffle={() => {
            void navigate({
              search: (previous) => ({ ...previous, seed: drawSeed() }),
            });
          }}
          onSizeChange={(next) => {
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
        />
      </div>

      {/* The gutters are the route's, as on the fiche — so the grid's own line
          of « no sprite » lands where the drawings it is standing in for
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
          // reader can tell « nothing under that word » from « nothing at all ».
          emptyMessage={
            q ? t('home.searchEmpty', { query: q }) : t('home.empty')
          }
          hasNextPage={query.hasNextPage}
          isFetchingNextPage={query.isFetchingNextPage}
          fetchNextPage={query.fetchNextPage}
          // What lets a cell be liked without being opened. Read here because
          // `features/auth` is the shell's alone to read — the same reason the
          // fiche reads it for its like button.
          ensureSession={ensureSession}
        />
      </div>
    </main>
  );
}

/**
 * One shuffle, drawn when the reader asks for « at random ».
 *
 * Here rather than in a schema: `@repo/contract` owns the bound a seed has to
 * fall inside, and this is the only place that draws one.
 */
const drawSeed = () => 1 + Math.floor(Math.random() * SPRITE_SEED_MAX);
