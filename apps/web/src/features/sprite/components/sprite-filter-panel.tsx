import { useId } from 'react';
import type { ReactNode } from 'react';
import {
  CloseIcon,
  GridIcon,
  SearchIcon,
  Tooltip,
  cx,
  inputVariants,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_CATEGORIES, SPRITE_SORTS } from '@repo/contract/sprite';

import { CATEGORY_KEYS, SORT_KEYS } from '#/features/sprite/constants';
import {
  isNarrowed,
  type SpriteFeedActions,
  type SpriteFeedFilters,
} from '#/features/sprite/feed-filters';
import {
  SPRITE_TILE_SIZES,
  TILE_SIZE_KEYS,
  TILE_SIZE_TRACKS,
} from '#/features/sprite/tile-size';

type SpriteFilterPanelProps = {
  filters: SpriteFeedFilters;
  actions: SpriteFeedActions;
  /** The search is still asked for over the page — see `SpriteSearchDialog`. */
  onSearchOpen: () => void;
};

/**
 * Every way of narrowing or arranging the feed, laid out at once.
 *
 * A line above the grid used to be all there was, a sentence whose words opened
 * what they named. That kept the page quiet, but it put each choice one click
 * away and the list of them nowhere: the reader had to open three things to
 * learn there were three things. A column has room for the whole list, and room
 * for the filters still to come, which a sentence did not.
 *
 * The same panel is the sidebar from `lg` up and the content of a sheet below
 * it — one list of controls, two ways of making room for it.
 *
 * Options are buttons with `aria-pressed` rather than radios, as the category
 * chips were: each sets one filter in place, and that is the word every other
 * toggle of this app uses for it.
 */
export function SpriteFilterPanel({
  filters,
  actions,
  onSearchOpen,
}: SpriteFilterPanelProps) {
  const { t } = useTranslations();
  const termId = useId();

  return (
    <div className="flex flex-col gap-6">
      {/* A field in looks only: typing happens in the dialog, which is where
          the suggestions are, so this is the button that opens it wearing the
          query in force. One way to search rather than two that disagree.

          The cross beside it is the only way to drop the query without also
          dropping the category — clearing not being the same gesture as
          searching again, it is a control of its own rather than an empty
          submission. */}
      <div
        className={cx(
          inputVariants({ size: 'sm' }),
          'items-stretch px-0 focus-within:ring-2 focus-within:ring-ring',
        )}
      >
        <button
          type="button"
          // Named after the gesture, described by what it shows: a screen
          // reader landing here is told what the feed is searched for, which
          // is what the sighted reader reads off the field — while the name
          // stays one thing to find it by, whatever the query.
          aria-label={t('home.searchOpen')}
          aria-describedby={termId}
          onClick={onSearchOpen}
          className="flex min-w-0 flex-1 cursor-text items-center gap-2 pl-2.5 text-left outline-none"
        >
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
          <span
            id={termId}
            className={cx(
              'truncate',
              filters.q ? 'italic' : 'text-muted-foreground',
            )}
          >
            {filters.q
              ? t('home.searchTerm', { query: filters.q })
              : t('home.searchPlaceholder')}
          </span>
        </button>
        {filters.q && (
          <Tooltip label={t('home.searchClear')}>
            <button
              type="button"
              aria-label={t('home.searchClear')}
              onClick={() => actions.onSearch(undefined)}
              className="flex shrink-0 cursor-pointer items-center px-2 text-muted-foreground outline-none hover:text-foreground"
            >
              <CloseIcon className="size-4" />
            </button>
          </Tooltip>
        )}
      </div>

      <FilterSection title={t('home.filterLabel')}>
        <FilterOption
          current={filters.category === undefined}
          onSelect={() => actions.onCategoryChange(undefined)}
        >
          {t('home.filterAllCategories')}
        </FilterOption>
        {SPRITE_CATEGORIES.map((value) => (
          <FilterOption
            key={value}
            current={value === filters.category}
            onSelect={() => actions.onCategoryChange(value)}
          >
            {t(CATEGORY_KEYS[value])}
          </FilterOption>
        ))}
      </FilterSection>

      <FilterSection title={t('home.sortLabel')}>
        {SPRITE_SORTS.map((value) => (
          <FilterOption
            key={value}
            current={value === filters.sort}
            onSelect={() => actions.onSortChange(value)}
            // Beside « at random » and only while it is the sort: picking the
            // option already picked fires nothing, so redrawing needs a control
            // of its own — and here it appears next to what it redraws rather
            // than coming and going somewhere it would push things about.
            trailing={
              value === 'random' && filters.sort === 'random' ? (
                <button
                  type="button"
                  className="cursor-pointer text-label text-muted-foreground underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={actions.onReshuffle}
                >
                  {t('home.reshuffle')}
                </button>
              ) : undefined
            }
          >
            {t(SORT_KEYS[value])}
          </FilterOption>
        ))}
      </FilterSection>

      {/* Last: the one setting about the page rather than about what is on it. */}
      <FilterSection title={t('home.sizeLabel')}>
        <div className="flex gap-1">
          {SPRITE_TILE_SIZES.map((value) => (
            <Tooltip key={value} label={t(TILE_SIZE_KEYS[value])}>
              <button
                type="button"
                aria-pressed={value === filters.size}
                aria-label={t(TILE_SIZE_KEYS[value])}
                onClick={() => actions.onSizeChange(value)}
                className={cx(
                  'flex size-9 cursor-pointer items-center justify-center border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                  value === filters.size
                    ? 'border-foreground text-foreground'
                    : 'border-border text-muted-foreground hover:text-foreground',
                )}
              >
                <GridIcon tracks={TILE_SIZE_TRACKS[value]} className="size-4" />
              </button>
            </Tooltip>
          ))}
        </div>
      </FilterSection>

      {/* Only when there is something to clear: a way out of nothing is a
          control that does nothing. */}
      {isNarrowed(filters) && (
        <button
          type="button"
          className="cursor-pointer self-start text-label text-muted-foreground underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          onClick={actions.onClear}
        >
          {t('home.filtersReset')}
        </button>
      )}
    </div>
  );
}

/**
 * A heading and the options under it, the heading being what names the group —
 * a screen reader landing on « Popular » hears that it is a sort.
 */
function FilterSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const id = useId();

  return (
    <section className="flex flex-col gap-1">
      <h2
        id={id}
        className="mb-1 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase"
      >
        {title}
      </h2>
      <div role="group" aria-labelledby={id} className="flex flex-col">
        {children}
      </div>
    </section>
  );
}

/**
 * One option, as a word with a square beside it when it is the one in force —
 * the same square the menus it replaces marked their pick with.
 */
function FilterOption({
  current,
  onSelect,
  trailing,
  children,
}: {
  current: boolean;
  onSelect: () => void;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <button
        type="button"
        aria-pressed={current}
        onClick={onSelect}
        className={cx(
          'flex flex-1 cursor-pointer items-center gap-2 py-1 text-left text-label outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
          current
            ? 'font-medium text-foreground'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        <span
          aria-hidden
          className={cx('size-1.5 shrink-0', current && 'bg-current')}
        />
        {children}
      </button>
      {trailing}
    </div>
  );
}
