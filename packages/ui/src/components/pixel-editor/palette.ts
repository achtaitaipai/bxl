/*
 * The sprite format, and the only module that knows how it is *worked*.
 *
 * A sprite is 64 characters read row by row: `-` for a transparent pixel, and
 * one digit per colour indexing into `PIXEL_PALETTE`. That is the format an
 * earlier version of this editor already wrote to its database, so the encoding
 * is inherited rather than chosen — hundreds of existing sprites decode with it
 * unchanged.
 *
 * The vocabulary that rests on — the ten colours, the grid, the character that
 * paints nothing — lives in `@repo/contract` and is re-exported below under the
 * names this editor has always used. It moved there when the server started
 * drawing sprites too, into the link previews it renders: this package has
 * React as a peer dependency and cannot be imported from the API's side of the
 * graph, while `@repo/contract` depends on nothing but zod and may be imported
 * anywhere. `@repo/contract` had been restating the format for exactly that
 * reason; now there is one copy and this file reads it like everyone else.
 *
 * Two conventions live side by side, deliberately:
 *
 *   - an *index* is what the component passes around (`-1`, or `0..9`)
 *   - a *character* is what the value carries (`'-'`, or `'0'..'9'`)
 *
 * `encodePixel` and `decodePixel` are the seam between them; nothing else
 * should spell out the mapping.
 */

import {
  PIXEL_COLOR_NAMES,
  PIXEL_GRID_SIZE,
  PIXEL_LENGTH,
  PIXEL_PALETTE,
  TRANSPARENT_PIXEL,
} from '@repo/contract/sprite';

export { PIXEL_COLOR_NAMES, PIXEL_GRID_SIZE, PIXEL_PALETTE };

/** The index that paints nothing — the eleventh swatch, and what `-` decodes to. */
export const TRANSPARENT_INDEX = -1;

// Aliased rather than renamed at the source: `TRANSPARENT_CHAR` and
// `PIXEL_COUNT` are what every module in this editor says, and the two names
// each describe their own side — a *character* in the value here, a *pixel* in
// the contract's length. One fact, spelled the way each caller reads it.
export const TRANSPARENT_CHAR = TRANSPARENT_PIXEL;

export const PIXEL_COUNT = PIXEL_LENGTH;

/**
 * A 64-character sprite. A plain alias rather than a branded type: the value
 * travels through form state and text columns, where a brand would only add
 * casts. `normalizeSprite` is what makes an untrusted string safe to render.
 */
export type Sprite = string;

/**
 * The character alphabet, index-aligned with `PIXEL_PALETTE`. `indexOf` returns
 * -1 for `-` — and for any other stray character — which is already
 * `TRANSPARENT_INDEX`, so decoding needs no special case. One digit per colour
 * is also what caps the palette at ten entries.
 */
const PIXEL_CHARS = PIXEL_PALETTE.map((_, index) => String(index)).join('');

export function encodePixel(index: number): string {
  return PIXEL_CHARS[index] ?? TRANSPARENT_CHAR;
}

export function decodePixel(char: string | undefined): number {
  return char === undefined ? TRANSPARENT_INDEX : PIXEL_CHARS.indexOf(char);
}

export function createEmptySprite(): Sprite {
  return TRANSPARENT_CHAR.repeat(PIXEL_COUNT);
}

/** The colour of a pixel, or `null` when it is transparent. */
export function colorAt(sprite: Sprite, position: number): string | null {
  return PIXEL_PALETTE[decodePixel(sprite[position])] ?? null;
}

/** One colour of the palette, and how much of a sprite it accounts for. */
export type ColorUsage = {
  /** Its index in `PIXEL_PALETTE`, which is also the character that encodes it. */
  index: number;
  color: (typeof PIXEL_PALETTE)[number];
  name: (typeof PIXEL_COLOR_NAMES)[number];
  /** Between 1 and `PIXEL_COUNT` — a colour that paints nothing is left out. */
  count: number;
};

/**
 * The colours a sprite is made of, most used first.
 *
 * Here rather than in the app that shows it, for the reason at the top of this
 * file: counting the colours means decoding the format, and this is the module
 * that owns the encoding. Transparency is not one of the entries — it is what
 * the 64 pixels have left over, and a caller that wants to show it can subtract
 * the counts from `PIXEL_COUNT`.
 *
 * Ties keep palette order: `Array.prototype.sort` is stable, and the entries go
 * in index by index.
 */
export function colorUsage(sprite: Sprite): ColorUsage[] {
  const counts = new Array<number>(PIXEL_PALETTE.length).fill(0);

  for (let position = 0; position < PIXEL_COUNT; position += 1) {
    const index = decodePixel(sprite[position]);
    // Transparent, and — through `decodePixel` — anything the alphabet does not
    // cover, which is the same -1.
    if (index === TRANSPARENT_INDEX) continue;

    counts[index] = (counts[index] ?? 0) + 1;
  }

  return PIXEL_PALETTE.map((color, index) => ({
    index,
    color,
    // Index-aligned by construction — see the note on `PIXEL_COLOR_NAMES`.
    name: PIXEL_COLOR_NAMES[index] as (typeof PIXEL_COLOR_NAMES)[number],
    count: counts[index] ?? 0,
  }))
    .filter((usage) => usage.count > 0)
    .sort((a, b) => b.count - a.count);
}

/**
 * Coerces anything into a renderable sprite: pads, truncates, and turns every
 * character outside the alphabet transparent. Applied to the incoming value, so
 * a row written by an older schema — or by hand — can never render `undefined`.
 */
export function normalizeSprite(value: string): Sprite {
  let sprite = '';

  for (let position = 0; position < PIXEL_COUNT; position += 1) {
    sprite += encodePixel(decodePixel(value[position]));
  }

  return sprite;
}

/**
 * Paints several pixels at once — a whole segment of a stroke — because
 * applying them one by one would mean reading the same stale sprite for each.
 * Returns the very same string when nothing changed, so callers can skip the
 * state update, and the `onValueChange` that goes with it, on identity.
 */
export function paintPixels(
  sprite: Sprite,
  positions: readonly number[],
  index: number,
): Sprite {
  const char = encodePixel(index);
  let painted = sprite;

  for (const position of positions) {
    if (position < 0 || position >= PIXEL_COUNT) continue;
    if (painted[position] === char) continue;

    painted = painted.slice(0, position) + char + painted.slice(position + 1);
  }

  return painted;
}

/** The four cells a fill spreads through, as row and column steps. */
const NEIGHBOURS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

/**
 * The pixels a bucket dropped on `origin` would cover: the run of cells reached
 * from it through neighbours of the same colour, orthogonally — a diagonal
 * touch is not a join, or every drawing with a checkerboard in it would flood
 * whole.
 *
 * Transparency is one of the colours here rather than a hole in the drawing:
 * filling the background is the most common thing anyone asks a bucket for.
 *
 * The region rather than the painted sprite, because the two callers want
 * different things from it — one paints it, the other outlines it under the
 * pointer — and painting is already `paintPixels`' job.
 */
export function fillRegion(sprite: Sprite, origin: number): number[] {
  if (origin < 0 || origin >= PIXEL_COUNT) return [];

  const target = sprite[origin];
  const seen = new Array<boolean>(PIXEL_COUNT).fill(false);
  // An explicit stack rather than recursion: sixty-four cells would never blow
  // one, but the frontier is the thing worth being able to read.
  const stack = [origin];
  const region: number[] = [];

  seen[origin] = true;

  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    region.push(next);

    const row = Math.floor(next / PIXEL_GRID_SIZE);
    const column = next % PIXEL_GRID_SIZE;

    // Stepped in rows and columns rather than by ±1 and ±PIXEL_GRID_SIZE on the
    // position: the linear form walks off the right edge straight onto the left
    // of the next row, and the fill leaks through the side of the sprite.
    for (const [rowStep, columnStep] of NEIGHBOURS) {
      const neighbourRow = row + rowStep;
      const neighbourColumn = column + columnStep;

      if (neighbourRow < 0 || neighbourRow >= PIXEL_GRID_SIZE) continue;
      if (neighbourColumn < 0 || neighbourColumn >= PIXEL_GRID_SIZE) continue;

      const neighbour = neighbourRow * PIXEL_GRID_SIZE + neighbourColumn;

      if (seen[neighbour] || sprite[neighbour] !== target) continue;

      seen[neighbour] = true;
      stack.push(neighbour);
    }
  }

  return region;
}

/**
 * A sprite whose pixels have moved. `source` names, for every cell of the
 * result, the cell of the original it takes its colour from — the inverse of
 * the transformation rather than the transformation itself, which is what
 * writing the result row by row asks for.
 *
 * One primitive for the three transforms below: they differ by two lines of
 * arithmetic, and three copies of the same nested loop would be three places to
 * get the row-major order wrong.
 */
function remapSprite(
  sprite: Sprite,
  source: (row: number, column: number) => { row: number; column: number },
): Sprite {
  let remapped = '';

  for (let row = 0; row < PIXEL_GRID_SIZE; row += 1) {
    for (let column = 0; column < PIXEL_GRID_SIZE; column += 1) {
      const from = source(row, column);

      remapped +=
        sprite[from.row * PIXEL_GRID_SIZE + from.column] ?? TRANSPARENT_CHAR;
    }
  }

  return remapped;
}

/**
 * A quarter turn clockwise. The only direction offered: the artboard is square,
 * so four presses come back to the drawing that was there, and a second button
 * turning the other way would say nothing the first cannot.
 */
export function rotateSprite(sprite: Sprite): Sprite {
  return remapSprite(sprite, (row, column) => ({
    row: PIXEL_GRID_SIZE - 1 - column,
    column: row,
  }));
}

/**
 * The drawing reflected. Named after the motion rather than after the axis it
 * happens about — a « horizontal mirror » swaps left and right, which is the
 * reading a button has to survive being pressed on.
 */
export function mirrorSprite(
  sprite: Sprite,
  axis: 'horizontal' | 'vertical',
): Sprite {
  return axis === 'horizontal'
    ? remapSprite(sprite, (row, column) => ({
        row,
        column: PIXEL_GRID_SIZE - 1 - column,
      }))
    : remapSprite(sprite, (row, column) => ({
        row: PIXEL_GRID_SIZE - 1 - row,
        column,
      }));
}

/**
 * The whole drawing moved, wrapping at the edges rather than clipping.
 *
 * Wrapping because the artboard is sixty-four pixels: a drawing nudged one cell
 * too far and clipped has lost a row nothing brings back, whereas a wrap is its
 * own undo — eight of them return the sprite that went in. The offsets are
 * folded into `0..7` first, so a drag of minus forty behaves like any other.
 */
export function translateSprite(
  sprite: Sprite,
  columns: number,
  rows: number,
): Sprite {
  const columnOffset =
    ((columns % PIXEL_GRID_SIZE) + PIXEL_GRID_SIZE) % PIXEL_GRID_SIZE;
  const rowOffset =
    ((rows % PIXEL_GRID_SIZE) + PIXEL_GRID_SIZE) % PIXEL_GRID_SIZE;

  if (columnOffset === 0 && rowOffset === 0) return sprite;

  return remapSprite(sprite, (row, column) => ({
    row: (row - rowOffset + PIXEL_GRID_SIZE) % PIXEL_GRID_SIZE,
    column: (column - columnOffset + PIXEL_GRID_SIZE) % PIXEL_GRID_SIZE,
  }));
}
