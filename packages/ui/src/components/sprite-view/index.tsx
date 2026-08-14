import { memo, type ComponentProps } from 'react';

import {
  colorAt,
  normalizeSprite,
  PIXEL_COUNT,
  PIXEL_GRID_SIZE,
  type Sprite,
} from '#components/pixel-editor/palette';
import { cn } from '#lib/tv';

export type SpriteViewProps = Omit<
  ComponentProps<'svg'>,
  'children' | 'viewBox'
> & {
  /** A 64-character sprite. Anything shorter, longer or stranger is coerced. */
  value: Sprite;
  /** The sprite's title. An empty one renders the drawing as decoration. */
  label: string;
};

/**
 * The read-only half of `PixelEditor` — one drawing, no controls.
 *
 * An `<svg>` with one `<rect>` per *opaque* pixel, rather than a grid of 64
 * elements: a feed renders twenty of these at once, the palette colours cannot
 * be Tailwind classes, and sixty-four inline `style` objects per card is a lot
 * of diffing for a picture that never changes. The viewBox also means the
 * browser rasterises once at whatever size the parent gives it, instead of
 * laying out cells that grow hairline seams at fractional sizes.
 *
 * No size prop, like the editor: the parent sets a width and the square follows.
 *
 * Memoised, because a drawing that never changes is still sixty-four elements to
 * rebuild every time its parent renders — and the parents here are a feed that
 * grows a page at a time and a combobox that re-renders on every keystroke.
 * Every prop those pass is a primitive, so the shallow comparison holds; the
 * props spread through to the `<svg>`, though, so a caller handing it an inline
 * `style` or handler gets a memo that never hits and no warning about it.
 */
export const SpriteView = memo(function SpriteView({
  value,
  label,
  className,
  ...props
}: SpriteViewProps) {
  const sprite = normalizeSprite(value);
  const pixels = [];

  for (let position = 0; position < PIXEL_COUNT; position += 1) {
    const color = colorAt(sprite, position);

    // A transparent pixel draws nothing, so it costs no node either.
    if (!color) continue;

    pixels.push(
      <rect
        key={position}
        x={position % PIXEL_GRID_SIZE}
        y={Math.floor(position / PIXEL_GRID_SIZE)}
        width={1}
        height={1}
        fill={color}
      />,
    );
  }

  return (
    <svg
      viewBox={`0 0 ${PIXEL_GRID_SIZE} ${PIXEL_GRID_SIZE}`}
      // Hard edges at any scale. Without it the browser antialiases each rect's
      // border and an 8× upscale grows a seam between every pixel.
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      // The transparency checkerboard is not a prop here: nothing in the app
      // wants one behind a finished drawing, and `pixel-checkerboard` is a
      // utility a caller that does — a story, the editor's artboard — puts on
      // `className` itself.
      className={cn('drop-shadow-sm block aspect-square w-full', className)}
      {...props}
    >
      {pixels}
    </svg>
  );
});
