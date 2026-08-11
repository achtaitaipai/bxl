import type { ComponentProps } from 'react';
import { useState } from 'react';

import { Trash2Icon } from 'lucide-react';

import { Button } from '#components/button';
import type { Sprite } from '#components/pixel-editor/palette';
import {
  createEmptySprite,
  normalizeSprite,
  paintPixels,
} from '#components/pixel-editor/palette';
import { PixelCanvas } from '#components/pixel-editor/pixel-canvas';
import { PixelPalette } from '#components/pixel-editor/pixel-palette';
import { useControllableValue } from '#components/pixel-editor/use-controllable-value';
import { tv } from '#lib/tv';

/**
 * A multipart component, so the styles come as slots rather than as one class
 * list — the canvas, the cells and the swatches are three different things.
 *
 * There is no size axis: the editor fills the width it is given and the grid
 * squares itself off from there, so a parent picks the size with a `max-w-*`,
 * a column or a grid cell. That also lets the palette use the full width when
 * there is one and fold onto a second row when there is not.
 */
export const pixelEditorVariants = tv({
  slots: {
    root: [
      'flex w-full flex-col gap-2',
      'data-disabled:pointer-events-none data-disabled:opacity-50',
    ],
    toolbar: 'flex justify-end',
    // No frame and no rules between the cells: the sprite is the drawing, and
    // the checkerboard alone says where the grid is.
    canvas: [
      'grid aspect-square w-full grid-rows-8 bg-surface',
      // The two classes the whole mobile story rests on: without `touch-none`
      // a finger drag scrolls the page instead of drawing, and without
      // `select-none` a long press starts selecting text mid-stroke.
      'touch-none select-none',
    ],
    cell: [
      'relative aspect-square',
      'cursor-crosshair outline-none',
      // Raised while focused so the ring is not clipped by the next cell.
      'focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring',
    ],
    // `auto-fit` gives the swatches a floor and a full row at once: the track
    // count is what fits at 2rem, and the tracks left empty — every one of them
    // when all eleven fit on a line — collapse, so the rest stretch across the
    // whole width. A plain `grid-cols-11` would shrink them without limit, and
    // a wrapping flex row would blow up whatever landed on the last line.
    palette: 'grid grid-cols-[repeat(auto-fit,minmax(2rem,1fr))] gap-1.5 pt-1',
    swatch: [
      'aspect-square w-full rounded-field border border-border',
      'cursor-pointer outline-none transition-transform',
      'hover:scale-105',
    ],
  },
});

export type PixelEditorProps = Omit<
  ComponentProps<'div'>,
  'defaultValue' | 'onChange'
> & {
  /** A 64-character sprite. Anything shorter, longer or stranger is coerced. */
  value?: Sprite;
  defaultValue?: Sprite;
  /**
   * Fired for every pixel painted — including each one crossed by a drag,
   * rather than once when the stroke ends, so a controlled parent keeps up
   * with the finger.
   */
  onValueChange?: (value: Sprite) => void;
  disabled?: boolean;
  /** Overridable so the wording can come from the app's own translations. */
  canvasLabel?: string;
  paletteLabel?: string;
  clearLabel?: string;
};

export function PixelEditor({
  value,
  defaultValue,
  onValueChange,
  disabled,
  canvasLabel = 'Sprite',
  paletteLabel = 'Color',
  clearLabel = 'Clear',
  className,
  ...props
}: PixelEditorProps) {
  const [sprite, setSprite] = useControllableValue(
    value === undefined ? undefined : normalizeSprite(value),
    normalizeSprite(defaultValue ?? createEmptySprite()),
    onValueChange,
  );
  // The active colour is the component's own business: keeping it internal is
  // what lets the editor be dropped in with nothing but a `defaultValue`.
  const [color, setColor] = useState(0);

  const slots = pixelEditorVariants();

  const handlePaint = (positions: readonly number[]) => {
    const next = paintPixels(sprite, positions, color);

    if (next !== sprite) setSprite(next);
  };

  const empty = createEmptySprite();

  return (
    <div
      data-disabled={disabled || undefined}
      className={slots.root({ class: className })}
      {...props}
    >
      <div className={slots.toolbar()}>
        <Button
          variant="ghost"
          size="md"
          aria-label={clearLabel}
          title={clearLabel}
          // Square: `Button`'s padding is sized for a label, and an icon on its
          // own needs a touch target instead — 40px, the height the size gives.
          className="w-10 px-0"
          // Nothing to undo once the grid is empty, and an always-live button
          // next to a blank canvas reads as if it did something.
          disabled={disabled || sprite === empty}
          onClick={() => setSprite(empty)}
        >
          <Trash2Icon className="size-5" aria-hidden="true" />
        </Button>
      </div>
      <PixelCanvas
        value={sprite}
        onPaint={handlePaint}
        disabled={disabled}
        label={canvasLabel}
        className={slots.canvas()}
        cellClassName={slots.cell()}
      />
      <PixelPalette
        value={color}
        onChange={setColor}
        disabled={disabled}
        label={paletteLabel}
        className={slots.palette()}
        swatchClassName={slots.swatch()}
      />
    </div>
  );
}
