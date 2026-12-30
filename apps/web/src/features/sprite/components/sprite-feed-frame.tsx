import { useState } from 'react';
import type { ReactNode } from 'react';
import { DialogShell, cx } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import {
  SpriteFeedBar,
  SpriteFeedState,
} from '#/features/sprite/components/sprite-feed-bar';
import { SpriteFilterPanel } from '#/features/sprite/components/sprite-filter-panel';
import { SpriteFilterSidebar } from '#/features/sprite/components/sprite-filter-sidebar';
import type {
  SpriteFeedActions,
  SpriteFeedFilters,
} from '#/features/sprite/feed-filters';

type SpriteFeedFrameProps = {
  filters: SpriteFeedFilters;
  actions: SpriteFeedActions;
  total?: number;
  /** What was searched for in place of what was typed, when that differs. */
  corrected?: string | null;
  /** Searches for what was typed after all. */
  onSearchExact: () => void;
  /**
   * How the line above the grid steps aside with the header. The shell's to
   * say — it is the one keeping the two bars together — so it is handed in
   * rather than imported from `app/`, which a feature may not reach into.
   */
  barClassName: string;
  /** The grid. */
  children: ReactNode;
};

/**
 * The feed's furniture around the grid: the sidebar beside it from `lg` up, and
 * below that the line above it and the sheet the same filters are found in.
 */
export function SpriteFeedFrame({
  filters,
  actions,
  total,
  corrected,
  onSearchExact,
  barClassName,
  children,
}: SpriteFeedFrameProps) {
  const { t } = useTranslations();
  const [sheetOpen, setSheetOpen] = useState(false);
  // One is the only count that takes the singular, and this wording is a flat
  // map with no plural rule behind it — so the two cases are two keys.
  const countLabel =
    total === undefined
      ? undefined
      : total === 1
        ? t('home.countOne', { count: total })
        : t('home.count', { count: total });

  return (
    <div className="flex">
      <SpriteFilterSidebar
        filters={filters}
        actions={actions}
        countLabel={countLabel}
      />

      <div className="min-w-0 flex-1">
        {/* Pinned under the header rather than scrolling away above the grid:
            the feed is unbounded, and searching it is worth doing halfway down.
            It leaves with the header rather than after it — see
            `barClassName`. Not there at all from `lg` up, where the sidebar
            has all of it. */}
        <div
          data-app-chrome
          className={cx(
            'sticky top-[var(--app-header)] z-20 bg-background lg:hidden',
            barClassName,
          )}
        >
          <SpriteFeedBar
            filters={filters}
            actions={actions}
            onFiltersOpen={() => setSheetOpen(true)}
          />
        </div>

        {/* A snap position of its own: at the size step that snaps, the first
            row is otherwise the nearest one, and the page would open already
            scrolled past these lines. */}
        <div
          className={cx(
            'flex snap-start flex-col gap-1 px-4 pt-3 sm:px-8',
            !corrected && 'lg:hidden',
          )}
        >
          <div className="lg:hidden">
            <SpriteFeedState
              category={filters.category}
              countLabel={countLabel}
              onCategoryClear={() => actions.onCategoryChange(undefined)}
            />
          </div>
          {corrected && filters.q && (
            <p className="text-label text-muted-foreground lg:pt-3">
              {t('home.searchCorrected', { query: corrected })}{' '}
              <button
                type="button"
                className="cursor-pointer underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                onClick={onSearchExact}
              >
                {t('home.searchExact', { query: filters.q })}
              </button>
            </p>
          )}
        </div>

        {/* The wall changes under a reader who is still in the field, which only
            shows to those who can see it. Said once the answer is in, and only
            for a search: the number on arrival is not news. */}
        <p role="status" className="sr-only">
          {filters.q && countLabel}
        </p>

        {children}
      </div>

      {/* A sheet on a phone and a plate above that — `DialogShell` decides —
          but only ever opened below `lg`, where the sidebar is not. Left open
          while the reader picks: narrowing a feed is often two choices, and the
          grid behind updates under the backdrop for each. */}
      <DialogShell
        open={sheetOpen}
        onOpenChange={({ open }) => setSheetOpen(open)}
        title={t('home.filtersTitle')}
        closeLabel={t('home.filtersClose')}
        scroll
      >
        <SpriteFilterPanel filters={filters} actions={actions} />
      </DialogShell>
    </div>
  );
}
