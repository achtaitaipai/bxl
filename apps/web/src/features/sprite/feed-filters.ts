import type { SpriteCategory, SpriteSearchSort } from '@repo/contract/sprite';

import type { SpriteTileSize } from '#/features/sprite/tile-size';

/**
 * What the address says the feed is, in full — resolved, so a part that prints
 * it never has to know that an absent `sort` means the default one.
 *
 * One type for the sidebar, its folded rail, the sheet a phone gets instead and
 * the line above the grid: four views of the same values, and a filter added to
 * one of them without the others is the drift this is here to catch.
 */
export type SpriteFeedFilters = {
  category?: SpriteCategory;
  q?: string;
  /** « Best match » only ever while there is a query to match. */
  sort: SpriteSearchSort;
  size: SpriteTileSize;
};

/**
 * …and how each of them is told otherwise. Callbacks rather than navigation:
 * these are all search params, and the route owns those.
 */
export type SpriteFeedActions = {
  onCategoryChange: (category: SpriteCategory | undefined) => void;
  /** `undefined` clears the search. */
  onSearch: (q: string | undefined) => void;
  onSortChange: (sort: SpriteSearchSort) => void;
  onReshuffle: () => void;
  onSizeChange: (size: SpriteTileSize) => void;
  /**
   * Drops what narrows the feed — the search and the category — in one entry of
   * history rather than two. The ordering and the size stay: they are how the
   * reader likes to look, not what they were looking for.
   */
  onClear: () => void;
};

/** Whether anything narrows the feed — what « clear » would have to undo. */
export const isNarrowed = (filters: SpriteFeedFilters) =>
  filters.category !== undefined || filters.q !== undefined;
