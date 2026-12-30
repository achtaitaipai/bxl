import { useLayoutEffect } from 'react';
import type { ReactNode } from 'react';
import type { SpriteListItem } from '@repo/api';
import { Button, ErrorText, cx } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useBackTo } from '#/hooks/use-back-to';
import { useInfiniteScroll } from '#/hooks/use-infinite-scroll';
import { SpriteTile } from '#/features/sprite/components/sprite-tile';
import {
  TILE_GRID_CLASS,
  type SpriteTileSize,
} from '#/features/sprite/tile-size';
import { apiErrorMessage } from '#/utils/api-error';

type SpriteGridProps = {
  sprites: SpriteListItem[];
  /** Which step the reader is on — the floor of every track. See `tile-size.ts`. */
  size: SpriteTileSize;
  isPending: boolean;
  /** The query's failure, worded here rather than by the calling route. */
  error?: unknown;
  /** Translated by the calling route: what « nothing » means depends on the screen. */
  emptyMessage: string;
  /** Under that message, when there is a way on from nothing. */
  emptyHint?: ReactNode;
  /** What is on screen answers a question the reader has since changed. */
  isStale?: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  /** Ignored result: see the same prop on `useInfiniteScroll`. */
  fetchNextPage: () => void | Promise<unknown>;
  /**
   * Passed straight through to every cell, where it is what turns the
   * double-tap on — see `SpriteTile`. Read by the calling route, `features/auth`
   * being the shell's alone; a route that hands nothing down gets a grid whose
   * cells are links and nothing more.
   */
  ensureSession?: () => Promise<string | null>;
};

/*
 * All four steps of the size control have this much in common, and no more: it
 * is a grid. The tracks, the gutters and the size of a caption are the step's —
 * the RAM pattern for three of them, one height-bounded column for the last —
 * and they live in `tile-size.ts`, along with the reasoning.
 */
const GRID_CLASS = 'grid';

/**
 * The public feed as a grid of drawings, a page at a time.
 *
 * The only face the data has: there is no list-with-controls beside it any
 * more, because there is no screen left that wants one — a drawing set aside is
 * a cell of this grid like any other, faded, and what its author may do to it
 * is on the page the cell opens. So a cell is a drawing with a title under it
 * and nothing more, wherever the grid is read.
 *
 * At the last size step the rows snap. Which is a property of the scroller
 * rather than of this list, and the scroller is the document — so the component
 * switches it on with an attribute on <html> for as long as that step is the one
 * showing, and the rules live in `styles.css`.
 */
export function SpriteGrid({
  sprites,
  size,
  isPending,
  error,
  emptyMessage,
  emptyHint,
  isStale = false,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  ensureSession,
}: SpriteGridProps) {
  const { t } = useTranslations();
  // Read once for the whole grid and handed to every cell: it is what a sprite's
  // own page comes back to, and it is the same answer for all of them. The
  // search travels with it, so a feed narrowed to a category and shuffled with a
  // seed is still that feed when the reader returns — at the row they left it
  // on, which is the router's doing: see `getScrollRestorationKey`.
  const from = useBackTo();
  const sentinelRef = useInfiniteScroll({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  });

  // Only at the last step: there a row is a whole screen, and coming to rest on
  // one is what « one sprite per row » was asking for. At the three grid steps
  // a row is a couple of centimetres, and snapping that pitch takes the scroll
  // away from the reader for nothing — see `styles.css`.
  //
  // And only once there are rows to come to rest on: the loading, empty and
  // failed screens below are a line of text, and snapping a document that has
  // nothing to snap to would leave the attribute describing a grid that is not
  // there.
  const snapping = size === 'full' && !isPending && sprites.length > 0;

  // Before the paint rather than after: an effect that runs late shows one frame
  // of unsnapped page.
  useLayoutEffect(() => {
    if (!snapping) return;
    document.documentElement.setAttribute('data-snap', '');
    return () => document.documentElement.removeAttribute('data-snap');
  }, [snapping]);

  const errorMessage = error ? apiErrorMessage(t, error) : undefined;

  // An empty wall being replaced is one still loading: « nothing matches » would
  // be said of a search that has not been answered.
  if (isPending || (isStale && sprites.length === 0)) {
    return <Note>{t('common.loading')}</Note>;
  }

  // Only when nothing is on screen does the error get to be the whole answer;
  // past the first page it is reported at the foot, below.
  if (sprites.length === 0) {
    return errorMessage ? (
      <Note alert>{t('sprite.list.error', { message: errorMessage })}</Note>
    ) : (
      <>
        <Note>{emptyMessage}</Note>
        {emptyHint}
      </>
    );
  }

  return (
    <>
      {/* Dimmed rather than replaced while the next answer is on its way: a
          wall that empties at every letter is one nobody can look at. */}
      <div
        aria-busy={isStale}
        className={cx('transition-opacity', isStale && 'opacity-50')}
      >
        <ul className={`${GRID_CLASS} ${TILE_GRID_CLASS[size]}`}>
          {sprites.map((sprite) => (
            // Every cell is a snap position, which for a grid means every row is
            // one: the cells of a row share a top edge, so the scroller comes to
            // rest on the row rather than on whichever cell it was nearest.
            <li key={sprite.id} className="snap-start">
              <SpriteTile
                sprite={sprite}
                from={from}
                ensureSession={ensureSession}
              />
            </li>
          ))}
        </ul>
      </div>

      {/* Watched by the observer, and kept out of the list so it is not
          announced as a cell. Unmounted while the last fetch is in error, or
          the observer would ask for the page that has just failed as fast as
          the retry can refuse it. */}
      {!errorMessage && <div ref={sentinelRef} aria-hidden className="h-px" />}

      {/* Both feet are snap positions of their own. Under `mandatory` — which is
          what the last size step asks for — a scroller has to come to rest on
          one, and anything trailing the last row without one is scrolled back
          off: the retry below is the only way out of a failed page, and the end
          of the feed is worth arriving at. */}
      {errorMessage ? (
        <div className="flex snap-start flex-col items-center gap-2 py-8">
          <ErrorText>
            {t('sprite.list.moreError', { message: errorMessage })}
          </ErrorText>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchNextPage()}
          >
            {t('common.retry')}
          </Button>
        </div>
      ) : (
        <p className="snap-start py-8 text-center font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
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

/** Loading, empty and first-page error all read as a line where the grid would start. */
function Note({ children, alert }: { children: string; alert?: boolean }) {
  return (
    <p
      role={alert ? 'alert' : undefined}
      className={
        alert
          ? 'py-8 text-body text-destructive'
          : 'py-8 text-body text-muted-foreground'
      }
    >
      {children}
    </p>
  );
}
