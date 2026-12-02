import type { TranslationKey } from '@repo/i18n';

/**
 * How big the home draws its sprites — the one setting of that page the server
 * knows nothing about, so it is declared here rather than in `@repo/contract`.
 * The route still parses it out of the URL like the rest: it belongs in the
 * address for the same reason the sort does, and a value nobody typed has to
 * fall back rather than throw.
 *
 * Four steps rather than a slider: the grid answers in whole columns, so
 * anything finer moves the drawings without changing what the reader sees. The
 * last of them is a step of its own kind — one sprite per row — and is sized by
 * the height rather than by a track floor; see `TILE_GRID_CLASS`.
 */
export const SPRITE_TILE_SIZES = ['small', 'medium', 'large', 'full'] as const;

export type SpriteTileSize = (typeof SPRITE_TILE_SIZES)[number];

/** What an address that says nothing means — see `TILE_GRID_CLASS`. */
export const DEFAULT_SPRITE_TILE_SIZE: SpriteTileSize = 'medium';

/**
 * The wording key of each step, guarded like `CATEGORY_KEYS` in `constants.ts`:
 * a fifth size without a key here fails the type-check rather than rendering a
 * button a screen reader cannot name.
 */
export const TILE_SIZE_KEYS = {
  small: 'home.size.small',
  medium: 'home.size.medium',
  large: 'home.size.large',
  full: 'home.size.full',
} satisfies Record<SpriteTileSize, TranslationKey>;

/**
 * How many tracks each step's `GridIcon` draws — the more of them, the smaller
 * the sprites. The last one is a single square, which is what that step is: one
 * sprite per row. Here rather than beside the one control that draws them: the
 * panel and its folded rail both wear the step in force as this icon.
 */
export const TILE_SIZE_TRACKS = {
  small: 4,
  medium: 3,
  large: 2,
  full: 1,
} satisfies Record<SpriteTileSize, number>;

/**
 * The RAM pattern — repeat, auto-fill, minmax — which is what three of the four
 * steps are: as many tracks as the width divides into, none narrower than the
 * `--tile` the step sets beside it.
 *
 * A constant of its own so the literal reaches Tailwind's scanner once, and so
 * the map below reads as four steps rather than four copies of one declaration.
 */
const RAM_TRACKS =
  'grid-cols-[repeat(auto-fill,minmax(min(var(--tile),100%),1fr))]';

/**
 * What each step does to the grid.
 *
 * The three grid steps set the floor of a track, twice: a phone has to disagree
 * with everything above it — at 11rem a 375px screen holds a single column,
 * which is a list of posters rather than a grid. Read as column counts on a
 * 375px screen they are three, two and one; at 1440px, nine, six and four.
 *
 * `full` is the last step and a different animal: one sprite per row, so there
 * is no floor to set — what has to be bounded is the *height*. An eight-pixel
 * square given the full width of a wide screen is taller than the screen, and a
 * reader who asked for one per row wants one per screen, not one per scroll. So
 * the single column is capped at what the viewport has left over and centred in
 * what remains; on a narrow screen the width binds first and the cap never
 * comes up.
 *
 * The 14rem taken off that height is what a standing sprite shares the screen
 * with: the header, the toolbar under it, the grid's padding, the tile's, and
 * the title line below the drawing. Generous rather than exact — a couple of
 * spare pixels under a drawing cost nothing, a couple missing put its caption
 * off screen — and written out rather than interpolated, like every other class
 * here, so Tailwind's scanner sees the value it has to generate.
 *
 * Two things ride along with the tracks, because both are the drawing's rather
 * than the page's:
 *
 * `--title`, the size of the caption. A 12px line under a sprite given the whole
 * width reads as a footnote, and the same line under a 96px thumbnail is half
 * the cell — so it is set per step, as a variable rather than a class handed down
 * to `SpriteTile`, which keeps the step in one place and the tile a tile.
 *
 * And the gutters. What separates two thumbnails has to separate two posters by
 * more, or the drawings run together into one field of colour; the row gap stays
 * the wider of the two, since it is also what holds a title away from the
 * drawing under it. `full` has one column and needs no column gap at all.
 */
export const TILE_GRID_CLASS = {
  small: `${RAM_TRACKS} [--tile:6rem] [--title:0.625rem] gap-x-3 gap-y-5 sm:[--tile:8rem] sm:gap-x-4 sm:gap-y-6`,
  medium: `${RAM_TRACKS} [--tile:8rem] [--title:0.75rem] gap-x-6 gap-y-8 sm:[--tile:11rem] sm:gap-x-8 sm:gap-y-10`,
  large: `${RAM_TRACKS} [--tile:11rem] [--title:0.875rem] gap-x-8 gap-y-10 sm:[--tile:15rem] sm:gap-x-12 sm:gap-y-14`,
  full: 'grid-cols-1 mx-auto max-w-[calc(100dvh-14rem)] [--title:1.25rem] gap-y-14 sm:gap-y-20',
} satisfies Record<SpriteTileSize, string>;
