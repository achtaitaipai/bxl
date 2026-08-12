import { useEffect, useRef } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import { Button, Select } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import {
  SPRITE_CATEGORIES,
  spriteCategoryInput,
  spriteId,
} from '@repo/contract/sprite';
import type { SpriteCategory } from '@repo/contract/sprite';
import { z } from 'zod';

import { useSession } from '#/features/auth/api/session';
import {
  spriteListQueryOptions,
  useSpriteListQuery,
} from '#/features/sprite/api/get-sprites';
import { useToggleSpriteLike } from '#/features/sprite/api/like-sprite';
import { SpriteGallery } from '#/features/sprite/components/sprite-gallery';
import { CATEGORY_KEYS } from '#/features/sprite/constants';
import { pageTitle } from '#/utils/document-title';

// The filter lives in the URL, so it survives a reload and can be shared —
// which also means anyone can type anything into it. A schema rather than a
// hand-written guard: a plain `validateSearch` function keeps whatever the URL
// held, while parsing drops the keys the route does not declare. `.catch`
// makes an unknown category fall back to "all" instead of throwing; the server
// still rejects one outright, this only spares the round-trip.
const searchInput = z.object({
  category: spriteCategoryInput.optional().catch(undefined),
  mine: z.boolean().optional().catch(undefined),
  // A like clicked while signed out, carried through `/sign-in?redirect=` and
  // pushed on return — see the effect in `Home`. Validated as an id so a
  // forged value falls away here rather than reaching the server.
  like: spriteId.optional().catch(undefined),
});

export const Route = createFileRoute('/')({
  validateSearch: searchInput,
  // The loader is keyed on the filter, so switching category re-runs it rather
  // than serving the previous one's warm entry.
  loaderDeps: ({ search: { category, mine } }) => ({ category, mine }),
  loader: ({ context: { queryClient }, deps: { category, mine } }) => {
    if (mine) return;

    void queryClient.prefetchInfiniteQuery(spriteListQueryOptions(category));
  },
  head: () => ({ meta: pageTitle(t('home.title')) }),
  component: Home,
});

function Home() {
  const { category, mine, like } = Route.useSearch();
  const { t } = useTranslations();
  const navigate = Route.useNavigate();
  // The shell reads the session; `features/sprite` is not allowed to.
  const { data: session } = useSession();
  const showingMine = Boolean(mine && session);
  const query = useSpriteListQuery(category, showingMine);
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
      <div className="sticky top-[var(--app-header)] z-20 flex h-[var(--app-toolbar)] items-center gap-3 border-b border-border bg-background px-4 sm:px-8">
        <div className="flex items-center gap-2 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
          <span aria-hidden className="hidden sm:inline">
            {t('home.filterLabel')}
          </span>
          <Select
            // Named here rather than by the label beside it, which is hidden on
            // a narrow screen — the control keeps its name at every width.
            aria-label={t('home.filterLabel')}
            size="sm"
            value={showingMine ? MINE_VALUE : (category ?? '')}
            onChange={(event) => {
              const value = event.currentTarget.value;

              void navigate({
                // An absent key clears the filter, rather than encoding
                // `category=`; picking one drops `mine`, and the other way round.
                search:
                  value === MINE_VALUE
                    ? { mine: true }
                    : value
                      ? { category: value as SpriteCategory }
                      : {},
              });
            }}
            className="w-auto min-w-40 font-sans tracking-normal normal-case"
          >
            <option value="">{t('home.filterAll')}</option>
            {session && (
              <option value={MINE_VALUE}>{t('header.mySprites')}</option>
            )}
            {SPRITE_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {t(CATEGORY_KEYS[value])}
              </option>
            ))}
          </Select>
        </div>

        {session && (
          <Button size="sm" className="ml-auto" asChild>
            <Link to="/sprites/new">{t('header.newSprite')}</Link>
          </Button>
        )}
      </div>

      <SpriteGallery
        sprites={sprites}
        isSignedIn={Boolean(session)}
        isPending={query.isPending}
        error={query.error}
        emptyMessage={t('home.empty')}
        hasNextPage={query.hasNextPage}
        isFetchingNextPage={query.isFetchingNextPage}
        fetchNextPage={query.fetchNextPage}
      />
    </main>
  );
}

/**
 * The one option of the filter that is not a category. A sentinel rather than
 * an empty-ish value, because « mes sprites » and « tous » are both the absence
 * of a category and have to be told apart.
 */
const MINE_VALUE = 'mine';
