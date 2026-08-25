import {
  PixelBuffer,
  drawGrid,
  encodePng,
  parseHex,
  type Rgb,
} from '@repo/png';
import {
  PIXEL_GRID_SIZE,
  PIXEL_PALETTE,
  TRANSPARENT_PIXEL,
} from '@repo/contract/sprite';

/*
 * One sprite, drawn as the picture a shared link shows.
 *
 * A bitmap rather than the SVG `SpriteView` renders, and not by choice: no
 * unfurler accepts SVG behind `og:image` — Slack, Discord, Twitter and Facebook
 * all want a raster. `@repo/png` is what writes it, and `packages/ui`'s
 * `spritePngBlob` is the same idea on the other side of the wire, against a
 * canvas that does not exist here.
 */

/**
 * 1.91:1, the ratio every unfurler crops its wide card from, at the size they
 * all name. The same two numbers as the site's own card in `apps/web` — a
 * convention both obey rather than a value either owns.
 */
export const PREVIEW_WIDTH = 1200;
export const PREVIEW_HEIGHT = 630;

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

/**
 * How big one sprite pixel is drawn: 56, so the artboard is 448 square. A card
 * is cropped differently by every client that shows one, and the drawing has to
 * survive the tightest of them — this leaves a margin wider than the artboard
 * on either side for that crop to eat.
 */
const CELL = 56;

/** A fifth of a sprite pixel: far enough to lift the drawing off the ground,
 * near enough that it never reads as a second drawing behind the first. */
const SHADOW_OFFSET = Math.round(CELL / 5);

const PALETTE = PIXEL_PALETTE.map(parseHex);

/**
 * The colour a sprite character paints, or `null` for the one that paints
 * nothing.
 *
 * `colorAt` in `@repo/ui` reaches the same answer through `decodePixel`; the
 * short form is enough here because this side only ever reads. Anything outside
 * the alphabet — a row written by an older schema, or by hand — reads as
 * transparent rather than throwing, for the reason `normalizeSprite` exists: a
 * malformed drawing should render oddly, not fail a request.
 */
function rgbAt(pixels: string, position: number): Rgb | null {
  const char = pixels[position];
  if (char === undefined || char === TRANSPARENT_PIXEL) return null;

  const index = Number.parseInt(char, 10);
  return Number.isNaN(index) ? null : (PALETTE[index] ?? null);
}

/**
 * The sprite as PNG bytes: the app's ground, and the drawing standing on its
 * own shadow in the middle of it — no frame and no plate, the way a tile stands
 * in the feed.
 *
 * Deterministic — the same sixty-four characters give the same bytes every
 * time — which is what lets the route hand out an ETag computed from the
 * drawing alone, with no timestamp to read.
 */
export function renderSpritePreview(pixels: string): Buffer {
  const artboard = PIXEL_GRID_SIZE * CELL;
  const canvas = new PixelBuffer(PREVIEW_WIDTH, PREVIEW_HEIGHT);

  canvas.fill(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT, GROUND);

  drawGrid(canvas, {
    x: Math.round((PREVIEW_WIDTH - artboard) / 2),
    y: Math.round((PREVIEW_HEIGHT - artboard) / 2),
    cell: CELL,
    columns: PIXEL_GRID_SIZE,
    rows: PIXEL_GRID_SIZE,
    colorAt: (column, row) => rgbAt(pixels, row * PIXEL_GRID_SIZE + column),
    shadow: { color: SHADOW, alpha: SHADOW_ALPHA, offset: SHADOW_OFFSET },
  });

  return encodePng(canvas);
}
