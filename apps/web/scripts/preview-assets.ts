import { PixelBuffer, drawGrid, encodePng, parseHex } from '@repo/png';
import { PIXEL_GRID_SIZE, PIXEL_PALETTE } from '@repo/contract/sprite';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  PREVIEW_IMAGE_HEIGHT,
  PREVIEW_IMAGE_WIDTH,
} from '#/utils/preview-image';

/*
 * The four files under `public/` that no build step can produce: the card a
 * shared link to this site shows, and the icons a tab wears before any script
 * has run.
 *
 * Run by hand — `pnpm --filter @repo/web preview-assets` — and the output is
 * committed. They are not generated at build time on purpose: what they show is
 * a design decision, and a picture that quietly redrew itself on every deploy
 * is a picture nobody ever looks at.
 *
 *   pnpm --filter @repo/web preview-assets
 */

/**
 * The eighteen drawings on the card, six across and three down.
 *
 * They are the demo drawings from `@repo/seed`, copied rather than imported:
 * that package is a leaf nothing depends on and should stay one, and fetching
 * from the live gallery would make this file's output depend on what happened
 * to be popular the day it ran. *Which* drawings the card shows is a design
 * choice rather than data — a spread across the categories, and enough
 * silhouette variety that the grid reads as a collection at the ~600px a card
 * is actually rendered at, not as a wall of the same blob six times.
 *
 * Copies, so they can drift, and it does not matter: `db:seed` may retire a
 * drawing without this card losing one.
 *
 * The palette, index by index:
 *   0 black  1 white   2 grey    3 blue   4 red
 *   5 yellow 6 orange  7 green   8 pink   9 brown
 *   - transparent
 */
function draw(...rows: readonly string[]): string {
  const pixels = rows.join('');

  // Checked rather than trusted, for the reason `@repo/seed` gives: a mistyped
  // row is a 63-character sprite that renders subtly shifted one pixel left,
  // and this file is edited by hand more often than it is read.
  if (
    rows.length !== PIXEL_GRID_SIZE ||
    pixels.length !== PIXEL_GRID_SIZE * PIXEL_GRID_SIZE ||
    !/^[-0-9]+$/.test(pixels)
  ) {
    throw new Error(`Malformed sprite:\n${rows.join('\n')}`);
  }

  return pixels;
}

const CARD_SPRITES = [
  // Little house
  draw(
    '---44---',
    '--4444--',
    '-444444-',
    '44444444',
    '-111111-',
    '-119911-',
    '-119911-',
    '-111111-',
  ),
  // Cat
  draw(
    '-2----2-',
    '-22--22-',
    '-222222-',
    '-202202-',
    '-222222-',
    '-220022-',
    '-222222-',
    '--2--2--',
  ),
  // Rocket
  draw(
    '---44---',
    '---11---',
    '--1111--',
    '--1111--',
    '--1111--',
    '-411114-',
    '--6666--',
    '---66---',
  ),
  // Flower
  draw(
    '--8--8--',
    '-888888-',
    '-885588-',
    '-888888-',
    '--8--8--',
    '---7----',
    '---7----',
    '--777---',
  ),
  // Pizza slice
  draw(
    '99999999',
    '66666666',
    '-646646-',
    '-666666-',
    '--6446--',
    '--6666--',
    '---66---',
    '--------',
  ),
  // Key
  draw(
    '--55----',
    '-5--5---',
    '-5--5---',
    '--55----',
    '---5----',
    '---5----',
    '---555--',
    '---5-5--',
  ),
  // Ghost
  draw(
    '--1111--',
    '-111111-',
    '11011011',
    '11111111',
    '11111111',
    '11111111',
    '11111111',
    '1-11-11-',
  ),
  // Fish
  draw(
    '--------',
    '--666--6',
    '-66666-6',
    '-6066666',
    '-6666666',
    '-66666-6',
    '--666--6',
    '--------',
  ),
  // Robot
  draw(
    '--2222--',
    '-222222-',
    '-232232-',
    '-222222-',
    '-200002-',
    '-222222-',
    '--2222--',
    '--2--2--',
  ),
  // Little tree
  draw(
    '--7777--',
    '-777777-',
    '77777777',
    '-777777-',
    '--7777--',
    '---99---',
    '---99---',
    '--9999--',
  ),
  // Sword
  draw(
    '---22---',
    '---22---',
    '---22---',
    '---22---',
    '-999999-',
    '---99---',
    '---99---',
    '--9999--',
  ),
  // Apple
  draw(
    '---97---',
    '--4444--',
    '-444444-',
    '44444444',
    '44444444',
    '44444444',
    '-444444-',
    '--4444--',
  ),
  // Hot air balloon
  draw(
    '--4444--',
    '-455554-',
    '45555554',
    '45555554',
    '-455554-',
    '--4444--',
    '---99---',
    '--9999--',
  ),
  // Little guy
  draw(
    '--6666--',
    '--6006--',
    '--6666--',
    '-333333-',
    '33333333',
    '--3333--',
    '--3--3--',
    '--9--9--',
  ),
  // Star
  draw(
    '---55---',
    '---55---',
    '55555555',
    '-555555-',
    '--5555--',
    '-55--55-',
    '-5----5-',
    '--------',
  ),
  // Sailboat
  draw(
    '---9----',
    '---91---',
    '---911--',
    '---9111-',
    '---9----',
    '-999999-',
    '--3333--',
    '33333333',
  ),
  // Bomb
  draw(
    '------55',
    '-----5--',
    '--000---',
    '-00000--',
    '0000000-',
    '0002000-',
    '0000000-',
    '-00000--',
  ),
  // Heart
  draw(
    '-44--44-',
    '44444444',
    '44444444',
    '44444444',
    '-444444-',
    '--4444--',
    '---44---',
    '--------',
  ),
] as const;

const COLUMNS = 6;
const ROWS = 3;

/**
 * Every number below is an integer multiple of the last, and that is the point:
 * a sprite pixel drawn at a fractional size is a sprite pixel with a soft edge,
 * and this is pixel art. 20 puts each drawing at 160 square; six of them and
 * five 40px gutters come to 1160 across a 1200 card, and three rows and two
 * gutters to 560 down a 630 one. Nothing is ever resampled.
 */
const SCALE = 20;
const GUTTER = 40;

const TILE = PIXEL_GRID_SIZE * SCALE;
const GRID_WIDTH = COLUMNS * TILE + (COLUMNS - 1) * GUTTER;
const GRID_HEIGHT = ROWS * TILE + (ROWS - 1) * GUTTER;

/**
 * The ground, and the ink the shadow is made of — `--color-muted` and
 * `--color-foreground` from `@repo/ui/styles.css`.
 *
 * Muted rather than `--color-background`, and this is the one place a card
 * deliberately does not look like the page it opens. The app's ground is level
 * with the palette's own white, on the reasoning that a sprite is read off its
 * drop shadow — which holds on a screen, at the size a tile is drawn, with the
 * rest of the gallery around it for scale. It stops holding in a card: a
 * preview is rendered at a few hundred pixels, once, against somebody else's
 * chrome, and a white drawing on a white ground is a card that arrives blank.
 * A shade down is enough to give every one of the ten colours an edge, and it
 * is a token from the same file rather than a colour invented here.
 */
const GROUND = parseHex('#e7ebee');
const SHADOW = parseHex('#0b0d10');

const SHADOW_ALPHA = 0.34;
const SHADOW_OFFSET = Math.round(SCALE / 5);

const PALETTE = PIXEL_PALETTE.map(parseHex);

/**
 * The resting icon: one square in the palette's red.
 *
 * The same *shape* the header draws at runtime, deliberately. `setFavicon` in
 * `src/utils/favicon.ts` replaces this the moment the app mounts, with a square
 * in whichever colour the mark beside the wordmark drew — and if the resting
 * icon were a sprite and the running one a square, the tab would visibly change
 * shape a beat after load, which reads as a glitch. Same shape, different
 * colour is what the header already does when it is clicked, so the swap is the
 * feature rather than a stutter.
 *
 * Red because it is `PIXEL_PALETTE[4]`, the entry `pickMarkColor` falls back to.
 */
const ICON_COLOR = PIXEL_PALETTE[4];

function cardPng(): Buffer {
  const canvas = new PixelBuffer(PREVIEW_IMAGE_WIDTH, PREVIEW_IMAGE_HEIGHT);
  canvas.fill(0, 0, PREVIEW_IMAGE_WIDTH, PREVIEW_IMAGE_HEIGHT, GROUND);

  const originX = Math.round((PREVIEW_IMAGE_WIDTH - GRID_WIDTH) / 2);
  const originY = Math.round((PREVIEW_IMAGE_HEIGHT - GRID_HEIGHT) / 2);

  CARD_SPRITES.forEach((sprite, index) => {
    const tileX = originX + (index % COLUMNS) * (TILE + GUTTER);
    const tileY = originY + Math.floor(index / COLUMNS) * (TILE + GUTTER);

    drawGrid(canvas, {
      x: tileX,
      y: tileY,
      cell: SCALE,
      columns: PIXEL_GRID_SIZE,
      rows: PIXEL_GRID_SIZE,
      colorAt: (column, row) => {
        const char = sprite[row * PIXEL_GRID_SIZE + column];
        // Transparent, and anything the alphabet does not cover: the ground
        // shows through, which is what the gallery does behind a tile too.
        return char ? (PALETTE[Number.parseInt(char, 10)] ?? null) : null;
      },
      shadow: { color: SHADOW, alpha: SHADOW_ALPHA, offset: SHADOW_OFFSET },
    });
  });

  return encodePng(canvas);
}

function squarePng(side: number): Buffer {
  const canvas = new PixelBuffer(side, side);
  // Full-bleed and opaque: iOS composites a transparent touch icon onto black
  // and rounds the corners itself, so an alpha channel here buys a dark ring.
  canvas.fill(0, 0, side, side, parseHex(ICON_COLOR));
  return encodePng(canvas);
}

/**
 * The icon as a vector, which is the one a browser prefers when it is offered
 * both: it stays sharp at whatever size the tab strip asks for, and it is the
 * same eight-unit viewBox `favicon.ts` draws into — the mark is one pixel of a
 * sprite, at rest as much as at runtime.
 */
function iconSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="${ICON_COLOR}"/></svg>\n`;
}

const publicDir = resolve(import.meta.dirname, '..', 'public');

await mkdir(publicDir, { recursive: true });

await Promise.all([
  writeFile(resolve(publicDir, 'og.png'), cardPng()),
  writeFile(resolve(publicDir, 'favicon.svg'), iconSvg()),
  writeFile(resolve(publicDir, 'favicon-32.png'), squarePng(32)),
  writeFile(resolve(publicDir, 'apple-touch-icon.png'), squarePng(180)),
]);

console.log(
  `Wrote og.png (${PREVIEW_IMAGE_WIDTH}×${PREVIEW_IMAGE_HEIGHT}, ` +
    `${CARD_SPRITES.length} sprites), favicon.svg, favicon-32.png and ` +
    `apple-touch-icon.png to ${publicDir}`,
);
