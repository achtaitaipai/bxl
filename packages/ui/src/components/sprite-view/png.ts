import {
  colorAt,
  normalizeSprite,
  PIXEL_COUNT,
  PIXEL_GRID_SIZE,
  type Sprite,
} from '#components/pixel-editor/palette';

/**
 * How many image pixels one sprite pixel becomes. 64 gives a 512px square —
 * large enough to be posted somewhere without looking like a thumbnail, and
 * around 7kB out of the browser's own encoder, which is not worth trimming.
 */
const DEFAULT_SCALE = 64;

/**
 * One sprite as a PNG file.
 *
 * `SpriteView` renders an `<svg>`, which is the right thing on screen and the
 * wrong thing to hand someone: there is no « save image as » that turns it into
 * a file another program opens. This is the export path, and it stays out of the
 * render path — the canvas is built, read and dropped inside one call, so a page
 * showing a hundred drawings pays nothing for it.
 *
 * One `fillRect` per opaque pixel rather than an 8×8 `ImageData` scaled up: at
 * an integer scale the rectangles land on exact boundaries, so the edges stay
 * hard without asking the browser to disable smoothing, and the palette's own
 * hex strings can be used as they are. The transparent pixels are left unpainted
 * and the PNG keeps their alpha.
 */
export async function spritePngBlob(
  value: Sprite,
  scale = DEFAULT_SCALE,
): Promise<Blob> {
  const sprite = normalizeSprite(value);
  const side = PIXEL_GRID_SIZE * scale;

  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;

  const context = canvas.getContext('2d');
  // Null when the browser refuses another context — rare, and out of our hands.
  // The caller has a message for it; what it must not do is download nothing.
  if (!context) throw new Error('A 2d canvas context is unavailable.');

  for (let position = 0; position < PIXEL_COUNT; position += 1) {
    const color = colorAt(sprite, position);
    if (!color) continue;

    context.fillStyle = color;
    context.fillRect(
      (position % PIXEL_GRID_SIZE) * scale,
      Math.floor(position / PIXEL_GRID_SIZE) * scale,
      scale,
      scale,
    );
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The canvas could not be encoded as a PNG.'));
    }, 'image/png');
  });
}
