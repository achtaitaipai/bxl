/*
 * The sprite format, and the only module that knows how it is encoded.
 *
 * A sprite is 64 characters read row by row: `-` for a transparent pixel, and
 * one digit per colour indexing into `PIXEL_PALETTE`. That is the format an
 * earlier version of this editor already wrote to its database, so the encoding
 * is inherited rather than chosen — hundreds of existing sprites decode with it
 * unchanged.
 *
 * Two conventions live side by side, deliberately:
 *
 *   - an *index* is what the component passes around (`-1`, or `0..9`)
 *   - a *character* is what the value carries (`'-'`, or `'0'..'9'`)
 *
 * `encodePixel` and `decodePixel` are the seam between them; nothing else
 * should spell out the mapping.
 */

export const PIXEL_PALETTE = [
  '#212529',
  '#f8f9fa',
  '#ced4da',
  '#228be6',
  '#fa5252',
  '#fcc419',
  '#ff922b',
  '#40c057',
  '#f06595',
  '#a52f01',
] as const;

/**
 * The names, index-aligned with `PIXEL_PALETTE`. A swatch is a button with no
 * text, so this is the only thing a screen reader has to go on — and a hex
 * triplet read out digit by digit names nothing anyone can act on.
 *
 * English, and overridable through the editor's `colorLabels` prop, like every
 * other string it renders.
 */
export const PIXEL_COLOR_NAMES = [
  'Black',
  'White',
  'Grey',
  'Blue',
  'Red',
  'Yellow',
  'Orange',
  'Green',
  'Pink',
  'Brown',
] as const;

/** The index that paints nothing — the eleventh swatch, and what `-` decodes to. */
export const TRANSPARENT_INDEX = -1;

export const TRANSPARENT_CHAR = '-';

export const PIXEL_GRID_SIZE = 8;

export const PIXEL_COUNT = PIXEL_GRID_SIZE * PIXEL_GRID_SIZE;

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
