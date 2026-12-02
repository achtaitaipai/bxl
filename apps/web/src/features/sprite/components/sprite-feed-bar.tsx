import { Fragment } from 'react';
import type { ReactNode } from 'react';
import {
  Button,
  CloseIcon,
  SearchIcon,
  SentenceDot,
  SentenceText,
  SentenceTrigger,
  FilterIcon,
  Tooltip,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { CATEGORY_KEYS } from '#/features/sprite/constants';
import type {
  SpriteFeedActions,
  SpriteFeedFilters,
} from '#/features/sprite/feed-filters';

type SpriteFeedBarProps = {
  filters: SpriteFeedFilters;
  actions: SpriteFeedActions;
  /**
   * How many sprites the feed holds under those filters, worded. Absent until
   * the count comes back — the line simply starts one segment later, rather
   * than holding a gap open for a number nobody has yet.
   */
  countLabel?: string;
  onSearchOpen: () => void;
  /** The filters are a sheet here rather than a column. */
  onFiltersOpen: () => void;
};

/**
 * The line above the wall, below `lg` only: the way into the filters, and what
 * they currently narrow the feed to — « Browse · 248 sprites · “cafe” ·
 * People ».
 *
 * Only what narrows. The ordering and an unfiltered « all categories » are what
 * a feed is when nobody touched it, and a line that spelled them out told the
 * reader nothing they did not already assume. Each part that does narrow comes
 * with its cross: taking one filter back out is the gesture a reader halfway
 * down the page reaches for, and opening the sheet for it is a long way round.
 *
 * From `lg` up there is nothing for it to do — the sidebar beside the grid
 * shows all of this ticked — so it is not there, and `--app-toolbar` is zero on
 * this page at that width. See `src/styles.css`, and the scroll padding that
 * has to agree with it.
 */
export function SpriteFeedBar({
  filters,
  actions,
  countLabel,
  onSearchOpen,
  onFiltersOpen,
}: SpriteFeedBarProps) {
  const { t } = useTranslations();
  const { q, category } = filters;

  /**
   * The sentence, as the parts it is made of — a list rather than markup in
   * order, so the dots between them are derived and a missing part never leaves
   * two of them running together.
   */
  const segments: { key: string; node: ReactNode }[] = [];

  if (countLabel) {
    segments.push({
      key: 'count',
      node: <SentenceText>{countLabel}</SentenceText>,
    });
  }

  if (q) {
    segments.push({
      key: 'term',
      node: (
        // The query reopens the field where it left off; the cross beside it is
        // the only way to drop it, clearing not being the same gesture as
        // searching again.
        <Removable
          label={t('home.searchClear')}
          onRemove={() => actions.onSearch(undefined)}
        >
          <SentenceTrigger
            label={t('home.searchLabel')}
            caret={false}
            className="italic"
            onClick={onSearchOpen}
          >
            {t('home.searchTerm', { query: q })}
          </SentenceTrigger>
        </Removable>
      ),
    });
  }

  if (category) {
    segments.push({
      key: 'category',
      node: (
        <Removable
          label={t('home.filterClear')}
          onRemove={() => actions.onCategoryChange(undefined)}
        >
          <span className="truncate text-label font-medium whitespace-nowrap">
            {t(CATEGORY_KEYS[category])}
          </span>
        </Removable>
      ),
    });
  }

  return (
    // The rule under the line belongs to the same box as its height: a border
    // drawn on a wrapper would add a pixel to a strip the scroll padding is
    // measured against.
    <div className="flex h-[var(--app-toolbar)] items-center gap-1 border-b border-border px-4 sm:px-8">
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2 shrink-0 gap-2 px-2"
        aria-haspopup="dialog"
        onClick={onFiltersOpen}
      >
        <FilterIcon className="size-4" />
        <span className="text-label">{t('home.filtersTitle')}</span>
      </Button>

      <div className="flex min-w-0 flex-1 items-center">
        {segments.map(({ key, node }, index) => (
          <Fragment key={key}>
            {index > 0 && <SentenceDot />}
            {node}
          </Fragment>
        ))}
      </div>

      <Tooltip label={t('home.searchOpen')}>
        <Button
          variant="ghost"
          size="sm"
          aria-label={t('home.searchOpen')}
          className="shrink-0 px-2 text-muted-foreground"
          onClick={onSearchOpen}
        >
          <SearchIcon className="size-4" />
        </Button>
      </Tooltip>
    </div>
  );
}

/** A part of the sentence that narrows the feed, and the cross that undoes it. */
function Removable({
  label,
  onRemove,
  children,
}: {
  label: string;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <span className="flex min-w-0 items-center">
      {children}
      <Tooltip label={label}>
        <Button
          variant="ghost"
          size="sm"
          aria-label={label}
          className="h-6 shrink-0 px-1 text-muted-foreground"
          onClick={onRemove}
        >
          <CloseIcon className="size-4" />
        </Button>
      </Tooltip>
    </span>
  );
}
