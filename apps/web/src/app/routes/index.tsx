import { useEffect, useRef } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import { Button } from '@repo/ui';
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
import { SpriteList } from '#/features/sprite/components/sprite-list';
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
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-h1 font-bold tracking-[-0.02em]">
            {t('home.title')}
          </h1>
          <p className="mt-1 text-body text-muted-foreground">
            {t('home.subtitle')}
          </p>
        </div>
        {session && (
          <Button size="sm" asChild>
            <Link to="/sprites/new">{t('header.newSprite')}</Link>
          </Button>
        )}
      </div>

      <nav
        aria-label={t('home.filterLabel')}
        className="mt-6 flex flex-wrap gap-2"
      >
        <FilterLink
          label={t('home.filterAll')}
          active={!category && !showingMine}
        />
        {session && (
          <FilterLink label={t('header.mySprites')} mine active={showingMine} />
        )}
        {SPRITE_CATEGORIES.map((value) => (
          <FilterLink
            key={value}
            label={t(CATEGORY_KEYS[value])}
            category={value}
            active={category === value}
          />
        ))}
      </nav>

      <div className="mt-8">
        <SpriteList
          sprites={sprites}
          isSignedIn={Boolean(session)}
          isPending={query.isPending}
          error={query.error}
          emptyMessage={t('home.empty')}
          hasNextPage={query.hasNextPage}
          isFetchingNextPage={query.isFetchingNextPage}
          fetchNextPage={query.fetchNextPage}
        />
      </div>
    </main>
  );
}

function FilterLink({
  label,
  category,
  mine,
  active,
}: {
  label: string;
  category?: SpriteCategory;
  mine?: boolean;
  active: boolean;
}) {
  return (
    <Link
      to="/"
      // An absent key clears the filter, rather than encoding `category=`.
      search={category ? { category } : mine ? { mine: true } : {}}
      aria-current={active ? 'page' : undefined}
      className={
        active
          ? 'bg-foreground px-3 py-1 text-label font-medium tracking-[0.02em] text-primary-foreground'
          : 'border border-border bg-surface px-3 py-1 text-label font-medium tracking-[0.02em] text-muted-foreground hover:bg-muted'
      }
    >
      {label}
    </Link>
  );
}
