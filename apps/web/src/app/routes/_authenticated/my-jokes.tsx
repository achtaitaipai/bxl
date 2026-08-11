import { Link, createFileRoute } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';

import {
  myJokesQueryOptions,
  useMyJokesQuery,
} from '#/features/joke/api/get-jokes';
import { JokeList } from '#/features/joke/components/joke-list';
import { MyJokeActions } from '#/features/joke/components/my-joke-actions';
import { pageTitle } from '#/utils/document-title';

export const Route = createFileRoute('/_authenticated/my-jokes')({
  loader: ({ context: { queryClient } }) => {
    void queryClient.prefetchInfiniteQuery(myJokesQueryOptions());
  },
  head: () => ({ meta: pageTitle(t('myJokes.title')) }),
  component: MyJokes,
});

function MyJokes() {
  const { t } = useTranslations();
  const query = useMyJokesQuery();

  const jokes = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t('myJokes.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('myJokes.subtitle')}
          </p>
        </div>
        <Button size="sm" asChild>
          <Link to="/jokes/new">{t('header.newJoke')}</Link>
        </Button>
      </div>

      <div className="mt-8">
        <JokeList
          jokes={jokes}
          // Nothing to read: `_authenticated` already turned away everyone else.
          isSignedIn
          isPending={query.isPending}
          error={query.error}
          emptyMessage={t('myJokes.empty')}
          hasNextPage={query.hasNextPage}
          isFetchingNextPage={query.isFetchingNextPage}
          fetchNextPage={query.fetchNextPage}
          // The row owns its delete, mutation included — see `MyJokeActions`.
          renderActions={(joke) => <MyJokeActions jokeId={joke.id} />}
        />
      </div>
    </main>
  );
}
