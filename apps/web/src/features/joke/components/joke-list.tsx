import type { ReactNode } from 'react';
import type { JokeListItem } from '@repo/api';
import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useInfiniteScroll } from '#/hooks/use-infinite-scroll';
import { JokeCard } from '#/features/joke/components/joke-card';
import { apiErrorMessage } from '#/utils/api-error';

type JokeListProps = {
  jokes: JokeListItem[];
  /** Read by the shell and handed down: the like button gates on it. */
  isSignedIn: boolean;
  isPending: boolean;
  /**
   * The query's failure, worded here rather than by the caller — every screen
   * showing a list would otherwise repeat the same translation.
   * Covers the whole list only while empty; otherwise reported at its foot.
   */
  error?: unknown;
  /** Translated by the calling route: « aucune blague » depends on the screen. */
  emptyMessage: string;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  /** Ignored result: see the same prop on `useInfiniteScroll`. */
  fetchNextPage: () => void | Promise<unknown>;
  /** Owner-only controls, decided per joke by the calling route. */
  renderActions?: (joke: JokeListItem) => ReactNode;
};

export function JokeList({
  jokes,
  isSignedIn,
  isPending,
  error,
  emptyMessage,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  renderActions,
}: JokeListProps) {
  const { t } = useTranslations();
  const sentinelRef = useInfiniteScroll({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  });

  const errorMessage = error ? apiErrorMessage(t, error) : undefined;

  if (isPending) {
    return (
      <p className="py-8 text-sm text-muted-foreground">
        {t('common.loading')}
      </p>
    );
  }

  // Only when nothing is on screen does the error get to be the whole answer.
  // Past the first page it is reported at the foot instead, below.
  if (jokes.length === 0) {
    if (errorMessage) {
      return (
        <p role="alert" className="py-8 text-sm text-destructive">
          {t('joke.list.error', { message: errorMessage })}
        </p>
      );
    }

    return <p className="py-8 text-sm text-muted-foreground">{emptyMessage}</p>;
  }

  return (
    <>
      <ul className="flex flex-col gap-4">
        {jokes.map((joke) => (
          <li key={joke.id}>
            <JokeCard
              joke={joke}
              isSignedIn={isSignedIn}
              actions={renderActions?.(joke)}
            />
          </li>
        ))}
      </ul>

      {/*
        Watched by the observer; kept out of the list so it is not announced.
        Unmounted while the last fetch is in error: the sentinel is still on
        screen, so observing it again would retry — and fail — on a loop. The
        button below is the way back, and mounting the sentinel again is what
        a successful retry does.
      */}
      {!errorMessage && <div ref={sentinelRef} aria-hidden className="h-px" />}

      {errorMessage ? (
        <div className="flex flex-col items-center gap-2 py-6">
          <p role="alert" className="text-sm text-destructive">
            {t('joke.list.moreError', { message: errorMessage })}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchNextPage()}
          >
            {t('common.retry')}
          </Button>
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {isFetchingNextPage
            ? t('common.loading')
            : hasNextPage
              ? null
              : t('joke.list.end')}
        </p>
      )}
    </>
  );
}
