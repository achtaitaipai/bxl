import { useState } from 'react';
import type { ReactNode } from 'react';
import { DialogShell, cx } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { SpriteFeedBar } from '#/features/sprite/components/sprite-feed-bar';
import { SpriteFilterPanel } from '#/features/sprite/components/sprite-filter-panel';
import { SpriteFilterSidebar } from '#/features/sprite/components/sprite-filter-sidebar';
import { SpriteSearchDialog } from '#/features/sprite/components/sprite-search-dialog';
import type {
  SpriteFeedActions,
  SpriteFeedFilters,
} from '#/features/sprite/feed-filters';

type SpriteFeedFrameProps = {
  filters: SpriteFeedFilters;
  actions: SpriteFeedActions;
  total?: number;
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
 * The feed's furniture around the grid: the sidebar beside it from `lg` up, the
 * line of state above it, and the two things asked for over the page — the
 * search, and below `lg` the filters themselves, as a sheet.
 *
 * One component rather than three siblings in the route because all of them
 * open the same search, and the sheet has to close before it does: two dialogs
 * stacked would be two focus traps fighting over one keyboard.
 */
export function SpriteFeedFrame({
  filters,
  actions,
  total,
  barClassName,
  children,
}: SpriteFeedFrameProps) {
  const { t } = useTranslations();
  const [searching, setSearching] = useState(false);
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
        onSearchOpen={() => setSearching(true)}
        countLabel={countLabel}
      />

      <div className="min-w-0 flex-1">
        {/* Pinned under the header rather than scrolling away above the grid:
            the feed is unbounded, and what narrows it is worth seeing halfway
            down. It leaves with the header rather than after it — see
            `barClassName`. Not there at all from `lg` up, where the sidebar
            says all of it. */}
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
            countLabel={countLabel}
            onSearchOpen={() => setSearching(true)}
            onFiltersOpen={() => setSheetOpen(true)}
          />
        </div>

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
        <SpriteFilterPanel
          filters={filters}
          actions={actions}
          onSearchOpen={() => {
            setSheetOpen(false);
            setSearching(true);
          }}
        />
      </DialogShell>

      {/* Over the page rather than in the line — and put away without a word
          here about focus: the dialog hands it back to whatever had it when it
          opened. */}
      <SpriteSearchDialog
        open={searching}
        value={filters.q ?? ''}
        onSearch={actions.onSearch}
        onClose={() => setSearching(false)}
      />
    </div>
  );
}
