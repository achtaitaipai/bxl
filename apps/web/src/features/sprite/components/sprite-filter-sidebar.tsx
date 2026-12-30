import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Button,
  CategoryIcon,
  GridIcon,
  SearchIcon,
  SidebarIcon,
  SortIcon,
  Tooltip,
  cx,
  useStoredFlag,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import {
  DEFAULT_SPRITE_SEARCH_SORT,
  DEFAULT_SPRITE_SORT,
} from '@repo/contract/sprite';

import { SpriteFilterPanel } from '#/features/sprite/components/sprite-filter-panel';
import { SpriteSearchField } from '#/features/sprite/components/sprite-search-field';
import { holdChromeThroughLayout } from '#/hooks/use-auto-hide-chrome';
import { CATEGORY_KEYS, SORT_KEYS } from '#/features/sprite/constants';
import type {
  SpriteFeedActions,
  SpriteFeedFilters,
} from '#/features/sprite/feed-filters';
import { TILE_SIZE_KEYS, TILE_SIZE_TRACKS } from '#/features/sprite/tile-size';

/** Namespaced like the guest notice's — one browser, several apps. */
const FOLDED_KEY = 'baxel:feed-filters-folded';

type SpriteFilterSidebarProps = {
  filters: SpriteFeedFilters;
  actions: SpriteFeedActions;
  /** How many sprites the filters let through, worded; absent until known. */
  countLabel?: string;
};

/**
 * The feed's filters, standing beside the grid from `lg` up — and from there
 * the only furniture the feed has: the line above the grid would only repeat
 * what is ticked a few centimetres to its left, so it stands down at this width
 * (see `--app-toolbar` in `src/styles.css`) and its count moves in here.
 *
 * It folds into a rail rather than away: one icon per filter, a square on the
 * ones that narrow the feed. Folded, it still says *whether* something is set,
 * which is what a reader halfway down a wall of drawings needs to know before
 * wondering why there are so few of them; unfolding it says *what*.
 *
 * Whether it is folded is remembered by the browser rather than written in the
 * address. The filters are what the page shows, and a link carries them; how
 * much room this reader likes to give them is theirs alone.
 *
 * Pinned like the bars above it, and climbing into their place when they step
 * aside — `chrome-hidden:` moves its top edge with the header, on the same
 * 200ms — and, like them, without sliding on the way into a page that arrives
 * with the chrome already hidden. Unlike them, the focus landing in it leaves
 * the header where it is: see the attribute on the element.
 *
 * Its width snaps rather than easing. Every frame of an animated width is a
 * grid of auto-filled tracks laid out again, drawings jumping from row to row
 * the whole way.
 */
export function SpriteFilterSidebar({
  filters,
  actions,
  countLabel,
}: SpriteFilterSidebarProps) {
  const { t } = useTranslations();
  const [folded, storeFolded] = useStoredFlag(FOLDED_KEY, false);
  // Unfolded by the rail's search button, which asks for the field and not for
  // the panel: the focus goes where the reader was heading.
  const [searchAsked, setSearchAsked] = useState(false);
  // The grid beside it changes width, and so its number of rows: the browser
  // scrolls to keep the reader's row in view, and the header is told that move
  // was not the reader's.
  const setFolded = (next: boolean) => {
    holdChromeThroughLayout();
    storeFolded(next);
  };

  return (
    <aside
      // What `src/styles.css` looks for to stand the line above the grid down,
      // and to keep this edge still on the way into the page. Not
      // `data-app-chrome`: that one also brings the header back whenever the
      // focus lands inside, which is right for a bar that may be off screen and
      // wrong for a column that never is — every click in it would pull the
      // header down over a reader who had scrolled it away.
      data-feed-sidebar
      aria-label={t('home.filtersTitle')}
      className={cx(
        'sticky top-[var(--app-header)] hidden h-[calc(100dvh-var(--app-header))] shrink-0 flex-col border-r border-border bg-background lg:flex',
        'transition-[top,height] duration-200 ease-out motion-reduce:transition-none chrome-hidden:top-0 chrome-hidden:h-dvh',
        folded ? 'w-12' : 'w-64',
      )}
    >
      {folded ? (
        <Rail
          filters={filters}
          onUnfold={() => {
            setSearchAsked(false);
            setFolded(false);
          }}
          onSearchOpen={() => {
            setSearchAsked(true);
            setFolded(false);
          }}
        />
      ) : (
        <>
          <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border pr-2 pl-4">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="font-mono text-label tracking-[0.16em] uppercase">
                {t('home.filtersTitle')}
              </span>
              {/* The count lives here from `lg` up, there being no line above
                  the grid to print it — and it is the answer to the filters
                  under it, so beside their title is where it reads. */}
              {countLabel && (
                <span className="truncate text-label text-muted-foreground tabular-nums">
                  {countLabel}
                </span>
              )}
            </span>
            <Tooltip label={t('home.filtersCollapse')}>
              <Button
                variant="ghost"
                size="sm"
                aria-label={t('home.filtersCollapse')}
                aria-expanded
                className="px-2 text-muted-foreground"
                onClick={() => setFolded(true)}
              >
                <SidebarIcon className="size-4" />
              </Button>
            </Tooltip>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4">
            <SpriteSearchField
              value={filters.q ?? ''}
              onSearch={actions.onSearch}
              autoFocus={searchAsked}
              className="shrink-0"
            />
            <SpriteFilterPanel filters={filters} actions={actions} />
          </div>
        </>
      )}
    </aside>
  );
}

/**
 * The sidebar folded: what each filter is, and whether it narrows the feed.
 *
 * Every icon unfolds the panel rather than opening a menu of its own. A rail of
 * four menus would be the old line again, turned on its side; the point of
 * folding is to keep the room, not to change how choosing works. The search does
 * one thing more: it puts the reader in the field.
 */
function Rail({
  filters,
  onUnfold,
  onSearchOpen,
}: {
  filters: SpriteFeedFilters;
  onUnfold: () => void;
  onSearchOpen: () => void;
}) {
  const { t } = useTranslations();

  return (
    <div className="flex flex-col items-center">
      <div className="flex h-11 w-full shrink-0 items-center justify-center border-b border-border">
        <RailButton
          label={t('home.filtersOpen')}
          expanded={false}
          onClick={onUnfold}
        >
          <SidebarIcon className="size-4" />
        </RailButton>
      </div>
      <div className="flex flex-col items-center gap-1 py-2">
        <RailButton
          label={t('home.searchOpen')}
          // What it is searching for, when it is: the name a screen reader
          // hears is the gesture, the tooltip is the state.
          hint={
            filters.q ? t('home.searchTerm', { query: filters.q }) : undefined
          }
          active={filters.q !== undefined}
          expanded={false}
          onClick={onSearchOpen}
        >
          <SearchIcon className="size-4" />
        </RailButton>
        <RailButton
          label={t('home.filterLabel')}
          hint={
            filters.category
              ? t(CATEGORY_KEYS[filters.category])
              : t('home.filterAllCategories')
          }
          active={filters.category !== undefined}
          expanded={false}
          onClick={onUnfold}
        >
          <CategoryIcon className="size-4" />
        </RailButton>
        <RailButton
          label={t('home.sortLabel')}
          hint={t(SORT_KEYS[filters.sort])}
          // Marked when it is not the default: an ordering does not narrow the
          // feed, but a reader who forgot they chose one is as puzzled by it.
          active={
            filters.sort !==
            (filters.q ? DEFAULT_SPRITE_SEARCH_SORT : DEFAULT_SPRITE_SORT)
          }
          expanded={false}
          onClick={onUnfold}
        >
          <SortIcon className="size-4" />
        </RailButton>
        <RailButton
          label={t('home.sizeLabel')}
          hint={t(TILE_SIZE_KEYS[filters.size])}
          expanded={false}
          onClick={onUnfold}
        >
          <GridIcon
            tracks={TILE_SIZE_TRACKS[filters.size]}
            className="size-4"
          />
        </RailButton>
      </div>
    </div>
  );
}

function RailButton({
  label,
  hint,
  active = false,
  expanded,
  onClick,
  children,
}: {
  label: string;
  /** The value in force, said by the tooltip after the label. */
  hint?: string;
  active?: boolean;
  /** Set on the buttons that unfold the panel, which is what they control. */
  expanded?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip
      label={hint ? `${label} · ${hint}` : label}
      positioning={{ placement: 'right' }}
    >
      <Button
        variant="ghost"
        size="sm"
        aria-label={label}
        aria-expanded={expanded}
        className={cx(
          'relative size-9 px-0',
          active ? 'text-foreground' : 'text-muted-foreground',
        )}
        onClick={onClick}
      >
        {children}
        {active && (
          <span
            aria-hidden
            className="absolute top-1.5 right-1.5 size-1.5 bg-foreground"
          />
        )}
      </Button>
    </Tooltip>
  );
}
