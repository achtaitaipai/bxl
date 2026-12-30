import {
  PIXEL_GRID_SIZE,
  PIXEL_PALETTE,
  TRANSPARENT_PIXEL,
} from '@repo/contract/sprite';

/** The side of the only picture the model looks at. */
export const PICTURE_SIZE = 224;

const CHANNELS = 3;

const COLORS = PIXEL_PALETTE.map((hex) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)),
);
const WHITE = [255, 255, 255];

/** The cubic everybody resizes with, at the sharpness Pillow uses. */
function cubic(distance: number): number {
  const x = Math.abs(distance);
  const a = -0.5;
  if (x < 1) return ((a + 2) * x - (a + 3)) * x * x + 1;
  if (x < 2) return (((x - 5) * x + 8) * x - 4) * a;
  return 0;
}

/** For each output pixel, the source pixels it is made of and how much of each. */
const WEIGHTS = Array.from({ length: PICTURE_SIZE }, (_, index) => {
  const center = ((index + 0.5) * PIXEL_GRID_SIZE) / PICTURE_SIZE;
  const from = Math.max(0, Math.trunc(center - 2 + 0.5));
  const to = Math.min(PIXEL_GRID_SIZE, Math.trunc(center + 2 + 0.5));
  const raw = Array.from({ length: to - from }, (_, offset) =>
    cubic(from + offset + 0.5 - center),
  );
  // What falls outside the drawing is shared out among what does not.
  const total = raw.reduce((sum, weight) => sum + weight, 0);

  return { from, weights: raw.map((weight) => weight / total) };
});

const toByte = (value: number) => Math.min(255, Math.max(0, Math.round(value)));

/**
 * A drawing as the model sees it: enlarged to 224 pixels, *smoothly*.
 *
 * Smoothly is the surprise. Eight hard squares a side is what a reader sees and
 * what the site draws, but the model has learned from photographs and reads
 * squares as squares: blurred into a shape, the same drawing is recognised
 * markedly more often. Transparent becomes white, which is what it is drawn on.
 *
 * Rows then columns, rounding to a byte in between — Pillow's own order, so that
 * a vector written here and one written by the export script agree.
 */
export function enlarge(pixels: string): Float32Array {
  const source = [...pixels].map((pixel) =>
    pixel === TRANSPARENT_PIXEL ? WHITE : (COLORS[Number(pixel)] ?? WHITE),
  );
  const picture = new Float32Array(CHANNELS * PICTURE_SIZE * PICTURE_SIZE);

  for (let channel = 0; channel < CHANNELS; channel += 1) {
    const rows = Array.from({ length: PIXEL_GRID_SIZE }, (_, y) =>
      WEIGHTS.map(({ from, weights }) =>
        toByte(
          weights.reduce(
            (sum, weight, offset) =>
              sum +
              weight *
                (source[y * PIXEL_GRID_SIZE + from + offset]?.[channel] ?? 0),
            0,
          ),
        ),
      ),
    );

    WEIGHTS.forEach(({ from, weights }, y) => {
      for (let x = 0; x < PICTURE_SIZE; x += 1) {
        const value = toByte(
          weights.reduce(
            (sum, weight, offset) =>
              sum + weight * (rows[from + offset]?.[x] ?? 0),
            0,
          ),
        );
        // From 0…255 to -1…1, which is the range the model was trained on.
        picture[(channel * PICTURE_SIZE + y) * PICTURE_SIZE + x] =
          value / 127.5 - 1;
      }
    });
  }

  return picture;
}
