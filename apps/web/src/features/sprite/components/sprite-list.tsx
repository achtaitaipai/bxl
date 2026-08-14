import type { ReactNode } from 'react';
import type { SpriteListItem } from '@repo/api';
import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useBackTo } from '#/hooks/use-back-to';
import { useInfiniteScroll } from '#/hooks/use-infinite-scroll';
import { SpriteCard } from '#/features/sprite/components/sprite-card';
import { apiErrorMessage } from '#/utils/api-error';

type SpriteListProps = {
  sprites: SpriteListItem[];
  /** Read by the shell and handed down: the like button gates on it. */
  isSignedIn: boolean;
  isPending: boolean;
  /**
   * The query's failure, worded here rather than by the caller — every screen
   * showing a list would otherwise repeat the same translation.
   * Covers the whole list only while empty; otherwise reported at its foot.
   */
  error?: unknown;
  /** Translated by the calling route: « aucun sprite » depends on the screen. */
  emptyMessage: string;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  /** Ignored result: see the same prop on `useInfiniteScroll`. */
  fetchNextPage: () => void | Promise<unknown>;
  /** Owner-only controls, decided per sprite by the calling route. */
  renderActions?: (sprite: SpriteListItem) => ReactNode;
};

export function SpriteList({
  sprites,
  isSignedIn,
  isPending,
  error,
  emptyMessage,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  renderActions,
}: SpriteListProps) {
  const { t } = useTranslations();
  // The way back for every fiche opened from this list — read once here, for the
  // reason spelled out on `useBackTo`.
  const from = useBackTo();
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
  if (sprites.length === 0) {
    if (errorMessage) {
      return (
        <p role="alert" className="py-8 text-sm text-destructive">
          {t('sprite.list.error', { message: errorMessage })}
        </p>
      );
    }

    return <p className="py-8 text-sm text-muted-foreground">{emptyMessage}</p>;
  }

  return (
    <>
      <ul className="flex flex-col gap-4">
        {sprites.map((sprite) => (
          <li key={sprite.id}>
            <SpriteCard
              sprite={sprite}
              isSignedIn={isSignedIn}
              from={from}
              actions={renderActions?.(sprite)}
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
            {t('sprite.list.moreError', { message: errorMessage })}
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
              : t('sprite.list.end')}
        </p>
      )}
    </>
  );
}
