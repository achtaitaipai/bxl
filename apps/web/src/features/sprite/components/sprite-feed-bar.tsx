import { Fragment, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Button,
  CloseIcon,
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverPositioner,
  PopoverTrigger,
  SearchIcon,
  SentenceDot,
  SentenceText,
  SentenceTrigger,
  Tooltip,
  UnderlineTab,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import {
  SPRITE_CATEGORIES,
  type SpriteCategory,
  type SpriteSort,
} from '@repo/contract/sprite';

import { CATEGORY_KEYS } from '#/features/sprite/constants';
import { SpriteGridSize } from '#/features/sprite/components/sprite-grid-size';
import { SpriteSearchDialog } from '#/features/sprite/components/sprite-search-dialog';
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
 * sprites · All categories · Recent » — whose words open what they name. The
 * page is a place to wander rather than a place to query, so what is permanently
 * on screen says *where the reader is*, and every way of going elsewhere is one
 * click inside that.
 *
 * Three things follow, and each is a rule this component keeps:
 *
 * The search is asked for **over** the page, not inside the line. Composing a
 * query is a gesture of its own, and the sentence is what says where the reader
 * already is — so the line stays whole and legible behind the dialog rather than
 * being replaced by a field for the length of a word. What comes back down into
 * the sentence is the query once it is settled: one more segment, quoted, with
 * the way to drop it beside it. See `SpriteSearchDialog`.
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
  // One is the only count that takes the singular, and this wording is a flat
  // map with no plural rule behind it — so the two cases are two keys.
  const countLabel =
    total === undefined
      ? undefined
      : total === 1
        ? t('home.countOne', { count: total })
        : t('home.count', { count: total });

  const categoryLabel = category
    ? t(CATEGORY_KEYS[category])
    : t('home.filterAllCategories');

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
      node: <SentenceText>{countLabel}</SentenceText>,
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
          <SentenceTrigger
            label={t('home.searchLabel')}
            caret={false}
            className="italic"
            onClick={() => setSearching(true)}
          >
            {t('home.searchTerm', { query: q })}
          </SentenceTrigger>
          <Tooltip label={t('home.searchClear')}>
            <Button
              variant="ghost"
              size="sm"
              aria-label={t('home.searchClear')}
              className="h-6 shrink-0 px-1 text-muted-foreground"
              onClick={() => onSearch(undefined)}
            >
              <CloseIcon className="size-4" />
            </Button>
          </Tooltip>
        </span>
      ),
    });
  }

  segments.push({
    key: 'category',
    node: (
      <PopoverTrigger asChild>
        <SentenceTrigger label={t('home.filterLabel')}>
          {categoryLabel}
        </SentenceTrigger>
      </PopoverTrigger>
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
    <div className="relative">
      <Popover
        open={pickingCategory}
        onOpenChange={(details) => setPickingCategory(details.open)}
        // Rendered inside the bar rather than portalled to `<body>`. Two things
        // depend on it: the bar slides out of the way with the chrome, and
        // floating-ui does not watch a reference's `transform`, so a portalled
        // panel would come unstuck from it for the length of that 200ms; and
        // `useAutoHideChrome` reveals the chrome again by asking whether the
        // newly focused element is inside `[data-app-chrome]`, which a panel
        // parked on `<body>` is not.
        portalled={false}
        // The drawer is opened from a word in a sentence, and the reader's eye
        // is already on that word. Ark would move focus into the panel on open;
        // the hand-rolled version never did, and the arrow keys have nothing to
        // walk here anyway — these are chips, not menu items.
        autoFocus={false}
        positioning={{
          // Anchored to the whole row, so it spans the bar rather than hanging
          // under the one word that opened it.
          placement: 'bottom-start',
          sameWidth: true,
          // Flush under the rule, and staying there: flipping above the bar or
          // sliding along it would both be answers to a problem a full-width
          // drawer under a pinned strip does not have.
          gutter: 0,
          flip: false,
          slide: false,
          overflowPadding: 0,
        }}
      >
        {/* The rule under the line belongs to the same box as its height, and
            that is not a detail: `box-sizing` is `border-box` everywhere here,
            so a border drawn on a wrapper *adds* a pixel to a strip whose
            height the whole page is measured against — and `scroll-padding-top`
            then leaves a snapped row one pixel below where it thinks it does,
            which under `mandatory` is a page that opens already scrolled. */}
        <PopoverAnchor asChild>
          <div className="flex h-[var(--app-toolbar)] items-center gap-1 border-b border-border px-4 sm:px-8">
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
                onClick={() => setSearching(true)}
              >
                <SearchIcon className="size-4" />
              </Button>
            </Tooltip>

            <SpriteGridSize value={size} onChange={onSizeChange} />
          </div>
        </PopoverAnchor>

        {/* Over the wall, not above it: the bar keeps its height whether this
            is open or not, so nothing on the page moves for the length of a
            choice. */}
        <PopoverPositioner className="z-20">
          <PopoverContent className="border-b border-border bg-background px-4 pb-3 shadow-[0_8px_24px_rgb(11_13_16/0.08)] outline-none sm:px-8">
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
          </PopoverContent>
        </PopoverPositioner>
      </Popover>

      {/* Over the page rather than in the line — and put away without a word
          here about focus: the dialog hands it back to whatever had it when it
          opened, which is the button or the segment that opened it. */}
      <SpriteSearchDialog
        open={searching}
        value={q ?? ''}
        onSearch={onSearch}
        onClose={() => setSearching(false)}
      />
    </div>
  );
}

/**
 * One category, as a word rather than as a pill.
 *
 * `aria-pressed` rather than a radio group: the chips are how the one filter is
 * set, and that is the word every other toggle in this app already uses for the
 * idea.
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
    <UnderlineTab aria-pressed={current} current={current} onClick={onSelect}>
      {children}
    </UnderlineTab>
  );
}
