import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import {
  SPRITE_CATEGORIES,
  type SpriteCategory,
  type SpriteSort,
} from '@repo/contract/sprite';

import { CATEGORY_KEYS, SORT_KEYS } from '#/features/sprite/constants';
import {
  SegmentDot,
  SegmentText,
  SegmentTrigger,
} from '#/features/sprite/components/feed-segment';
import { SpriteGridSize } from '#/features/sprite/components/sprite-grid-size';
import { SpriteSearch } from '#/features/sprite/components/sprite-search';
import { SpriteSortMenu } from '#/features/sprite/components/sprite-sort-menu';
import type { SpriteTileSize } from '#/features/sprite/tile-size';

type SpriteFeedBarProps = {
  /** What the address says the feed is, in full. */
  category?: SpriteCategory;
  q?: string;
  sort: SpriteSort;
  size: SpriteTileSize;
  /**
   * How many sprites the feed holds under those filters. Absent until the count
   * comes back — the line simply starts one segment later, rather than holding a
   * gap open for a number nobody has yet.
   */
  total?: number;
  onCategoryChange: (category: SpriteCategory | undefined) => void;
  onSearch: (q: string | undefined) => void;
  onSortChange: (sort: SpriteSort) => void;
  onReshuffle: () => void;
  onSizeChange: (size: SpriteTileSize) => void;
};

/**
 * The line above the wall.
 *
 * It carries no controls in the usual sense: it carries a sentence — « 248
 * sprites · Toutes catégories · Récents » — whose words open what they name. The
 * page is a place to wander rather than a place to query, so what is permanently
 * on screen says *where the reader is*, and every way of going elsewhere is one
 * click inside that.
 *
 * Three things follow, and each is a rule this component keeps:
 *
 * The search does not sit beside the sentence, it **takes its place**. A field
 * added to the line would be a second thing to look at, and a line that grew a
 * row when opened would push the drawings down. So the segments come out, the
 * field goes in at the same height, and what is being searched under comes back
 * behind the caret as plain text. Closing puts the query down into the sentence
 * as one more segment, quoted, with the way to drop it beside it.
 *
 * The categories open **over** the wall rather than under the line. A drawer that
 * pushed would move every drawing on screen for the length of a choice, and would
 * leave a snapped row somewhere `scroll-padding-top` no longer describes — see
 * `--app-toolbar` in `src/styles.css`, which the whole page measures itself
 * against and which has to stay one number.
 *
 * And the size of the grid folds into a menu, being the one thing here that is
 * about the page rather than about what is on it.
 *
 * It navigates nothing itself: all of these are search params, and the route owns
 * those — same contract as `SpriteSearch` and `SpriteGridSize`, which it is made
 * of.
 */
export function SpriteFeedBar({
  category,
  q,
  sort,
  size,
  total,
  onCategoryChange,
  onSearch,
  onSortChange,
  onReshuffle,
  onSizeChange,
}: SpriteFeedBarProps) {
  const { t } = useTranslations();
  const [searching, setSearching] = useState(false);
  const [pickingCategory, setPickingCategory] = useState(false);
  const drawerId = useId();
  const bar = useRef<HTMLDivElement>(null);
  // Where the focus goes when the field is put away: back onto the thing that
  // opened it, rather than to the top of the document.
  const searchButton = useRef<HTMLButtonElement>(null);

  // The drawer is the one part of this line that floats over the page, so it is
  // the one part that has to be dismissible from outside itself. Both ways out
  // live here rather than on the panel: a pointer landing anywhere else is a
  // dismissal, and Escape is one wherever the focus happens to be.
  useEffect(() => {
    if (!pickingCategory) return;

    const dismiss = (event: PointerEvent) => {
      if (!bar.current?.contains(event.target as Node)) {
        setPickingCategory(false);
      }
    };
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPickingCategory(false);
    };

    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', close);

    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', close);
    };
  }, [pickingCategory]);

  const closeSearch = () => {
    setSearching(false);
    searchButton.current?.focus();
  };

  // Zero takes the singular in French as one does, and this wording is a flat map
  // with no plural rule behind it — so the two cases are two keys.
  const countLabel =
    total === undefined
      ? undefined
      : total > 1
        ? t('home.count', { count: total })
        : t('home.countOne', { count: total });

  const categoryLabel = category
    ? t(CATEGORY_KEYS[category])
    : t('home.filterAllCategories');

  const sortLabel = t(SORT_KEYS[sort]);

  /**
   * The sentence, as the parts it is made of.
   *
   * A list rather than markup laid out in order, so the punctuation between them
   * is *derived* — every part but the first is preceded by a dot, whether or not
   * the count came back and whether or not there is a query to show. Written out
   * inline, a missing part leaves either two dots running together or none at all.
   */
  const segments: { key: string; node: ReactNode }[] = [];

  if (countLabel) {
    segments.push({
      key: 'count',
      node: <SegmentText>{countLabel}</SegmentText>,
    });
  }

  if (q) {
    segments.push({
      key: 'term',
      node: (
        // The query, put back down into the sentence. The segment reopens the
        // field where it left off; the button beside it is the only way to drop
        // the query, clearing not being the same gesture as closing.
        <span className="flex min-w-0 items-center">
          <SegmentTrigger
            label={t('home.searchLabel')}
            caret={false}
            className="italic"
            onClick={() => setSearching(true)}
          >
            {t('home.searchTerm', { query: q })}
          </SegmentTrigger>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t('home.searchClear')}
            title={t('home.searchClear')}
            className="h-6 shrink-0 px-1 text-muted-foreground"
            onClick={() => onSearch(undefined)}
          >
            <CloseIcon />
          </Button>
        </span>
      ),
    });
  }

  segments.push({
    key: 'category',
    node: (
      <SegmentTrigger
        label={t('home.filterLabel')}
        aria-expanded={pickingCategory}
        aria-controls={drawerId}
        // Written by hand here, where Ark is not the one opening anything: it is
        // what turns the caret over, like it does on the two real menus.
        data-state={pickingCategory ? 'open' : 'closed'}
        onClick={() => setPickingCategory((open) => !open)}
      >
        {categoryLabel}
      </SegmentTrigger>
    ),
  });

  segments.push({
    key: 'sort',
    node: (
      <SpriteSortMenu
        value={sort}
        onChange={onSortChange}
        onReshuffle={onReshuffle}
      />
    ),
  });

  return (
    // `relative` for the drawer alone, which hangs off the bottom edge of the bar
    // and is positioned against it.
    <div ref={bar} className="relative">
      {/* The rule under the line belongs to the same box as its height, and that
          is not a detail: `box-sizing` is `border-box` everywhere here, so a
          border drawn on a wrapper *adds* a pixel to a strip whose height the
          whole page is measured against — and `scroll-padding-top` then leaves a
          snapped row one pixel below where it thinks it does, which under
          `mandatory` is a page that opens already scrolled. */}
      <div className="flex h-[var(--app-toolbar)] items-center gap-1 border-b border-border px-4 sm:px-8">
        <div className="flex min-w-0 flex-1 items-center">
          {searching ? (
            <>
              <SpriteSearch
                value={q ?? ''}
                onSearch={onSearch}
                onClose={closeSearch}
                className="text-label font-medium"
              />
              {/* What the query is being read under, once there is a query to
                  read anything under. Reported rather than offered: while the
                  field is open there is one thing to act on, and it is the
                  field. */}
              {q && (
                <SegmentText>
                  <SegmentDot />
                  {[countLabel, categoryLabel, sortLabel]
                    .filter(Boolean)
                    .join(' · ')}
                </SegmentText>
              )}
            </>
          ) : (
            segments.map(({ key, node }, index) => (
              <Fragment key={key}>
                {index > 0 && <SegmentDot />}
                {node}
              </Fragment>
            ))
          )}
        </div>

        <Button
          ref={searchButton}
          variant="ghost"
          size="sm"
          aria-label={searching ? t('home.searchClose') : t('home.searchOpen')}
          title={searching ? t('home.searchClose') : t('home.searchOpen')}
          className="shrink-0 px-2 text-muted-foreground"
          onClick={() => (searching ? closeSearch() : setSearching(true))}
        >
          {searching ? <CloseIcon /> : <SearchIcon />}
        </Button>

        <SpriteGridSize value={size} onChange={onSizeChange} />
      </div>

      {/* Over the wall, not above it: the bar keeps its height whether this is
          open or not, so nothing on the page moves for the length of a choice. */}
      {pickingCategory && (
        <div
          id={drawerId}
          className="absolute inset-x-0 top-full z-20 border-b border-border bg-background px-4 pb-3 shadow-[0_8px_24px_rgb(11_13_16/0.08)] sm:px-8"
        >
          <div
            role="group"
            aria-label={t('home.filterLabel')}
            className="flex flex-wrap gap-x-1 gap-y-2"
          >
            <CategoryChip
              current={category === undefined}
              onSelect={() => {
                onCategoryChange(undefined);
                setPickingCategory(false);
              }}
            >
              {t('home.filterAll')}
            </CategoryChip>
            {SPRITE_CATEGORIES.map((value) => (
              <CategoryChip
                key={value}
                current={value === category}
                onSelect={() => {
                  onCategoryChange(value);
                  setPickingCategory(false);
                }}
              >
                {t(CATEGORY_KEYS[value])}
              </CategoryChip>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * One category, as a word rather than as a pill.
 *
 * `aria-pressed` rather than a radio group: the chips are how the one filter is
 * set, and that is the word every other toggle in this app already uses for the
 * idea. The one in force is underlined rather than filled — a row of black
 * lozenges over a wall of drawings is a second palette competing with the first.
 */
function CategoryChip({
  current,
  onSelect,
  children,
}: {
  current: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={current}
      onClick={onSelect}
      className={`cursor-pointer border-b-2 px-2 py-1 text-label tracking-[0.02em] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
        current
          ? 'border-foreground font-medium text-foreground'
          : 'border-transparent text-muted-foreground hover:text-foreground'
      }`}
    >
      {children}
    </button>
  );
}

const SearchIcon = () => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="square"
    className="size-4"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

const CloseIcon = () => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="square"
    className="size-4"
  >
    <path d="M5 5l14 14M19 5L5 19" />
  </svg>
);
