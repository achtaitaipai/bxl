/*
 * A sprite drawn by nobody.
 *
 * A port of the generator an earlier version of this project ran server-side,
 * kept because the drawings it makes are the ones the sprite format was shaped
 * around — and because its palette *is* `PIXEL_PALETTE`, colour for colour and
 * in the same order, so an index there is already a character here.
 *
 * Apart from the encoding it borrows from `palette.ts`, this module stands on
 * its own: everything else in the editor is a pure `Sprite -> Sprite`, and a
 * generator that reads `Math.random` does not belong among them.
 *
 * It no longer reads it directly, though — the source of randomness is a
 * parameter, defaulting to `Math.random`. That is what makes `spriteFromSeed`
 * below possible, and with it the avatar every profile has before its owner
 * picks one: the same integer has to draw the same face on every page, in every
 * browser, for as long as the account exists.
 *
 * The shape of it, in two passes:
 *
 *   1. half the grid is drawn a cell at a time and mirrored as it goes, each
 *      cell kept or dropped by a probability field that stands for a silhouette
 *   2. every pixel with two or more empty sides is turned black, which outlines
 *      the silhouette without anything having to know where its edge is
 */

import type { Sprite } from '#components/pixel-editor/palette';
import {
  encodePixel,
  PIXEL_GRID_SIZE,
  PIXEL_PALETTE,
  TRANSPARENT_CHAR,
} from '#components/pixel-editor/palette';

/** The mirror line, and — the grid being square — the half-height too. */
const CENTER = PIXEL_GRID_SIZE / 2;

/** The black of the palette, which the outlining pass paints with. */
const OUTLINE_CHAR = encodePixel(0);

/** How often the colour drifts, one cell to the next. See `makeGrid`. */
const DRIFT = 0.1;

/** Two empty sides is a corner, and a corner is where an outline goes. */
const OUTLINE_THRESHOLD = 2;

/** Whatever `Math.random` is: a number in `[0, 1)`, drawn afresh each call. */
export type Random = () => number;

function randBool(random: Random, probability: number): boolean {
  return random() < probability;
}

function randomColor(random: Random): string {
  return encodePixel(Math.floor(random() * PIXEL_PALETTE.length));
}

/*
 * The four silhouettes, as the *probability that a cell is left empty*: 0 is a
 * cell that is always drawn, 1 one that never is. `x` is the distance from the
 * mirror line rather than a column, so all four are written about the left half
 * and the right half comes for free.
 *
 * Values above 1 are fine and mean the same as 1 — `randBool` reads them the
 * same way — which is why the circle keeps its original divisor rather than a
 * normalised one.
 */

/** Faded by distance from the middle of the sprite, in every direction. */
function circleTemplate(x: number, y: number): number {
  return Math.hypot(x, CENTER - y) / Math.ceil(Math.hypot(CENTER, CENTER));
}

/** The same, in taxicab distance, which squares the circle into a diamond. */
function losangeTemplate(x: number, y: number): number {
  return (x + Math.abs(CENTER - y)) / (CENTER + CENTER);
}

/** Faded sideways only: a column of full-height rows. */
function rectTemplate(x: number): number {
  return x / CENTER;
}

/** Faded by angle rather than by distance — dense at the bottom, sparse at the top. */
function triangleTemplate(x: number, y: number): number {
  return 1 - Math.atan2(y, x) / (Math.PI / 2);
}

const TEMPLATES = [
  circleTemplate,
  losangeTemplate,
  rectTemplate,
  triangleTemplate,
];

/**
 * The drawn half, mirrored.
 *
 * One template for the whole sprite. The original drew a fresh one for every
 * single cell, which on the grid it ran on averaged the four fields into a
 * blur; over sixty-four pixels there is not enough room for that, and what
 * comes out is noise rather than a silhouette.
 *
 * The colour survives across rows on purpose: a fresh one per cell would be
 * confetti, and one per sprite would be a monochrome. Drifting one cell in ten
 * is what gives the drawings their bands.
 */
function makeGrid(random: Random): string[] {
  const template = TEMPLATES[Math.floor(random() * TEMPLATES.length)]!;
  const grid = new Array<string>(PIXEL_GRID_SIZE * PIXEL_GRID_SIZE).fill(
    TRANSPARENT_CHAR,
  );
  let color = randomColor(random);

  for (let y = 0; y < PIXEL_GRID_SIZE; y += 1) {
    for (let x = 0; x < CENTER; x += 1) {
      if (randBool(random, template(x, y))) continue;
      if (randBool(random, DRIFT)) color = randomColor(random);

      const row = y * PIXEL_GRID_SIZE;

      grid[row + CENTER + x] = color;
      // The grid is even, so the mirror line falls between two columns and the
      // reflection of `CENTER + x` is one short of `CENTER - x`.
      grid[row + CENTER - x - 1] = color;
    }
  }

  return grid;
}

/**
 * Blackens every pixel with two or more empty sides, the edge of the sprite
 * counting as empty.
 *
 * In place, and reading the same array it writes: the test is only ever « is
 * this transparent », and nothing here is ever *made* transparent, so a pixel
 * already outlined answers exactly as it did before. A copy would cost a pass
 * and change nothing.
 */
function outline(grid: string[]): void {
  for (let y = 0; y < PIXEL_GRID_SIZE; y += 1) {
    for (let x = 0; x < PIXEL_GRID_SIZE; x += 1) {
      const position = y * PIXEL_GRID_SIZE + x;

      if (grid[position] === TRANSPARENT_CHAR) continue;

      let empty = 0;

      if (y === 0 || grid[position - PIXEL_GRID_SIZE] === TRANSPARENT_CHAR)
        empty += 1;
      if (x === 0 || grid[position - 1] === TRANSPARENT_CHAR) empty += 1;
      if (
        y === PIXEL_GRID_SIZE - 1 ||
        grid[position + PIXEL_GRID_SIZE] === TRANSPARENT_CHAR
      )
        empty += 1;
      if (x === PIXEL_GRID_SIZE - 1 || grid[position + 1] === TRANSPARENT_CHAR)
        empty += 1;

      if (empty >= OUTLINE_THRESHOLD) grid[position] = OUTLINE_CHAR;
    }
  }
}

/**
 * A whole sprite, drawn from nothing.
 *
 * It can never come back empty, which matters: `spritePixels` in
 * `@repo/contract` rejects an all-transparent drawing, and a button that
 * sometimes produced an unpublishable sprite would be its own kind of bug. Each
 * of the four templates returns 0 somewhere on the middle column — `rect` and
 * `losange` at `x = 0`, `circle` at the centre, `triangle` below the top row —
 * and `randBool(0)` is false, so at least one cell is always drawn.
 */
export function randomSprite(random: Random = Math.random): Sprite {
  const grid = makeGrid(random);

  outline(grid);

  return grid.join('');
}

/**
 * mulberry32 — thirty-two bits of state, one multiply-xorshift per draw.
 *
 * Chosen for what it is not: `Math.random` cannot be seeded, and everything
 * stronger is a dependency. This is nine lines, has a period of 2³², and passes
 * enough of the usual tests to draw a face. It is not cryptographic and nothing
 * here wants it to be.
 *
 * The `>>> 0` and `>>> 15` are what keep the arithmetic in unsigned 32 bits;
 * `Math.imul` is the 32-bit multiply JavaScript's own `*` is not.
 */
function mulberry32(seed: number): Random {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The same drawing, every time, for one integer.
 *
 * This is the avatar a profile has before its owner picks a sprite. The seed
 * lives in the database — see `AVATAR_SEED_MAX` in `@repo/contract/profile` —
 * and the drawing is computed here rather than stored, which is why an avatar
 * costs four bytes on the wire instead of sixty-four.
 *
 * Pure, and cheap enough to call during a render: sixty-four cells, two passes.
 * The callers memoise it anyway, since a feed draws the same author's face
 * twenty times a page.
 */
export function spriteFromSeed(seed: number): Sprite {
  return randomSprite(mulberry32(seed));
}
