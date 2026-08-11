import { Link, createFileRoute } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import { JOKE_CATEGORIES, jokeCategoryInput } from '@repo/contract/joke';
import type { JokeCategory } from '@repo/contract/joke';
import { z } from 'zod';

import { useSession } from '#/features/auth/api/session';
import {
  jokeListQueryOptions,
  useJokeListQuery,
} from '#/features/joke/api/get-jokes';
import { JokeList } from '#/features/joke/components/joke-list';
import { CATEGORY_KEYS } from '#/features/joke/constants';
import { pageTitle } from '#/utils/document-title';

// The filter lives in the URL, so it survives a reload and can be shared —
// which also means anyone can type anything into it. A schema rather than a
// hand-written guard: a plain `validateSearch` function keeps whatever the URL
// held, while parsing drops the keys the route does not declare. `.catch`
// makes an unknown category fall back to "all" instead of throwing; the server
// still rejects one outright, this only spares the round-trip.
const searchInput = z.object({
  category: jokeCategoryInput.optional().catch(undefined),
  mine: z.boolean().optional().catch(undefined),
});

export const Route = createFileRoute('/')({
  validateSearch: searchInput,
  // The loader is keyed on the filter, so switching category re-runs it rather
  // than serving the previous one's warm entry.
  loaderDeps: ({ search: { category, mine } }) => ({ category, mine }),
  loader: ({ context: { queryClient }, deps: { category, mine } }) => {
    if (mine) return;

    void queryClient.prefetchInfiniteQuery(jokeListQueryOptions(category));
  },
  head: () => ({ meta: pageTitle(t('home.title')) }),
  component: Home,
});

function Home() {
  const { category, mine } = Route.useSearch();
  const { t } = useTranslations();
  // The shell reads the session; `features/joke` is not allowed to.
  const { data: session } = useSession();
  const showingMine = Boolean(mine && session);
  const query = useJokeListQuery(category, showingMine);

  const jokes = query.data?.pages.flatMap((page) => page.items) ?? [];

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
            <Link to="/jokes/new">{t('header.newJoke')}</Link>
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
          <FilterLink label={t('header.myJokes')} mine active={showingMine} />
        )}
        {JOKE_CATEGORIES.map((value) => (
          <FilterLink
            key={value}
            label={t(CATEGORY_KEYS[value])}
            category={value}
            active={category === value}
          />
        ))}
      </nav>

      <div className="mt-8">
        <JokeList
          jokes={jokes}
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
  category?: JokeCategory;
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
