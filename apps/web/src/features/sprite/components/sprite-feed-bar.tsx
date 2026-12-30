import { Button, CloseIcon, FilterIcon, SentenceDot, Tooltip } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { SpriteSearchField } from '#/features/sprite/components/sprite-search-field';
import { CATEGORY_KEYS } from '#/features/sprite/constants';
import type {
  SpriteFeedActions,
  SpriteFeedFilters,
} from '#/features/sprite/feed-filters';

type SpriteFeedBarProps = {
  filters: SpriteFeedFilters;
  actions: SpriteFeedActions;
  /** The filters are a sheet here rather than a column. */
  onFiltersOpen: () => void;
};

/**
 * The line above the wall, below `lg` only: the search, and the way into
 * everything else that narrows or arranges the feed.
 *
 * The search is a field here and not a button leading to one, because it is the
 * gesture this line is for: one press, and the reader is typing. What the feed
 * is narrowed to is said under it, by `SpriteFeedState`, which scrolls away.
 *
 * From `lg` up there is nothing for it to do — the sidebar beside the grid
 * holds all of this — so it is not there, and `--app-toolbar` is zero on this
 * page at that width. See `src/styles.css`, and the scroll padding that has to
 * agree with it.
 */
export function SpriteFeedBar({
  filters,
  actions,
  onFiltersOpen,
}: SpriteFeedBarProps) {
  const { t } = useTranslations();

  return (
    // The rule under the line belongs to the same box as its height: a border
    // drawn on a wrapper would add a pixel to a strip the scroll padding is
    // measured against.
    <div className="flex h-[var(--app-toolbar)] items-center gap-2 border-b border-border px-4 sm:px-8">
      <SpriteSearchField
        value={filters.q ?? ''}
        onSearch={actions.onSearch}
        className="min-w-0 flex-1"
      />
      <Button
        variant="ghost"
        size="sm"
        className="-mr-2 shrink-0 gap-2 px-2"
        aria-haspopup="dialog"
        onClick={onFiltersOpen}
      >
        <FilterIcon className="size-4" />
        <span className="text-label">{t('home.filtersTitle')}</span>
      </Button>
    </div>
  );
}

/**
 * What the feed currently is, below `lg`: how many drawings, and the category
 * they are narrowed to, with the cross that undoes it. The sidebar says the same
 * at the widths where there is one.
 *
 * Only what narrows. The ordering and an unfiltered « all categories » are what
 * a feed is when nobody touched it, and a line that spelled them out told the
 * reader nothing they did not already assume.
 */
export function SpriteFeedState({
  category,
  countLabel,
  onCategoryClear,
}: {
  category: SpriteFeedFilters['category'];
  /** Absent until the count comes back; the line then starts one segment later. */
  countLabel?: string;
  onCategoryClear: () => void;
}) {
  const { t } = useTranslations();

  return (
    <div className="flex h-6 items-center text-label text-muted-foreground">
      {countLabel && <span className="tabular-nums">{countLabel}</span>}
      {countLabel && category && <SentenceDot />}
      {category && (
        <span className="flex min-w-0 items-center">
          <span className="truncate font-medium text-foreground">
            {t(CATEGORY_KEYS[category])}
          </span>
          <Tooltip label={t('home.filterClear')}>
            <Button
              variant="ghost"
              size="sm"
              aria-label={t('home.filterClear')}
              className="h-6 shrink-0 px-1 text-muted-foreground"
              onClick={onCategoryClear}
            >
              <CloseIcon className="size-4" />
            </Button>
          </Tooltip>
        </span>
      )}
    </div>
  );
}
