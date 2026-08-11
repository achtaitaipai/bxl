import type { ComponentProps, CSSProperties } from 'react';
import { useState } from 'react';

import { Trash2Icon } from 'lucide-react';

import { Button } from '#components/button';
import type { Sprite } from '#components/pixel-editor/palette';
import {
  createEmptySprite,
  normalizeSprite,
  paintPixels,
  PIXEL_COLOR_NAMES,
  PIXEL_GRID_SIZE,
  PIXEL_PALETTE,
} from '#components/pixel-editor/palette';
import { PixelCanvas } from '#components/pixel-editor/pixel-canvas';
import { PixelPalette } from '#components/pixel-editor/pixel-palette';
import { useControllableValue } from '#components/pixel-editor/use-controllable-value';
import { tv } from '#lib/tv';

/**
 * A multipart component, so the styles come as slots rather than as one class
 * list — the frame, the cells and the swatches are different things.
 *
 * The editor is drawn as one instrument: a header, the artboard, a palette
 * deck, divided by the same 1px rule the rest of the system uses for a border.
 * The frame is the point — an artboard whose transparent pixels are near-white
 * has no edge of its own, and without one it dissolves into the page.
 *
 * There is no size axis: the editor fills the width it is given and the grid
 * squares itself off from there, so a parent picks the size with a `max-w-*`,
 * a column or a grid cell. That also lets the palette use the full width when
 * there is one and fold onto a second row when there is not.
 */
export const pixelEditorVariants = tv({
  slots: {
    root: [
      'flex w-full flex-col border border-border bg-surface',
      // The palette lays itself out against the editor's width, not the
      // viewport's — the same editor is a phone-wide field on one page and a
      // narrow sidebar control on another.
      '@container',
      'data-disabled:pointer-events-none data-disabled:opacity-50',
    ],
    header: 'flex h-10 shrink-0 items-center border-b border-border',
    readout:
      'px-3 text-label tracking-[0.08em] tabular-nums text-muted-foreground',
    // Square, so the lone icon gets a touch target rather than the padding
    // `Button` sizes for a label. No rule of its own: the header holds one
    // control and one readout, and a divider between them would be separating
    // nothing. The frame is what anchors it.
    clear: 'ml-auto w-10 px-0',
    canvas: [
      'relative grid aspect-square w-full grid-rows-8 pixel-checkerboard',
      // The two classes the whole mobile story rests on: without `touch-none`
      // a finger drag scrolls the page instead of drawing, and without
      // `select-none` a long press starts selecting text mid-stroke.
      'touch-none select-none',
    ],
    rules: 'pointer-events-none absolute inset-0 pixel-rules',
    cell: [
      'relative aspect-square cursor-crosshair outline-none',
      // The hover preview: the pixel wears the colour it is about to be
      // painted, at enough opacity to read over whatever is already there.
      // On a 64-pixel sprite the cells are large enough that guessing which one
      // the pointer is in is the editor's one real ambiguity.
      'after:pointer-events-none after:absolute after:inset-0',
      'after:bg-[var(--pixel-active)] after:opacity-0 hover:after:opacity-70',
      'after:transition-opacity after:duration-75',
      // Inset, and raised over the rules overlay, which is painted above every
      // cell and would otherwise cross the ring.
      'focus-visible:z-10 focus-visible:inset-ring-2 focus-visible:inset-ring-ring',
    ],
    // Two counts, and no `auto-fit`. Eleven is prime, so a track count derived
    // from the available width lands on a ragged tail at almost every size —
    // 9 + 2, or a single orphan on a third row, which reads as a bug rather
    // than as a wrap. Six is the one count that breaks eleven evenly enough to
    // look deliberate, and it holds a 32px swatch down to the narrowest column
    // the editor is used in. Past 30rem all eleven fit on one line at that size,
    // which is where the palette lines up with the artboard above it.
    palette:
      'grid grid-cols-6 gap-2 border-t border-border p-3 @min-[30rem]:grid-cols-11',
    swatch: [
      'aspect-square w-full cursor-pointer rounded-field outline-none',
      // An edge of its own: the two near-white swatches are otherwise invisible
      // against the surface they sit on.
      'inset-ring inset-ring-black/15',
      // Selected is a black frame *outside* the swatch; focus is a blue one
      // inside it. Two different treatments on purpose — the old ring did both
      // jobs in the accent colour, which made a focused swatch look chosen, and
      // made the chosen state all but vanish on the blue swatch itself.
      'aria-checked:ring-2 aria-checked:ring-foreground aria-checked:ring-offset-2 aria-checked:ring-offset-surface',
      'focus-visible:inset-ring-2 focus-visible:inset-ring-ring',
      // Hover shows a quarter-strength ghost of that frame — a preview of the
      // choice. `not-aria-checked` rather than plain `hover`, because the two
      // rules have equal specificity and the already-selected swatch must not
      // fade under the pointer.
      'transition-shadow not-aria-checked:hover:ring-2 not-aria-checked:hover:ring-foreground/20 not-aria-checked:hover:ring-offset-2 not-aria-checked:hover:ring-offset-surface',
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
  transparentLabel?: string;
  /** Index-aligned with `PIXEL_PALETTE` — ten names, in palette order. */
  colorLabels?: readonly string[];
};

export function PixelEditor({
  value,
  defaultValue,
  onValueChange,
  disabled,
  canvasLabel = 'Sprite',
  paletteLabel = 'Color',
  clearLabel = 'Clear',
  transparentLabel = 'Transparent',
  colorLabels = PIXEL_COLOR_NAMES,
  className,
  style,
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
  const [cursor, setCursor] = useState<number | null>(null);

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
      // Inherited by every cell, which is where the hover preview reads it.
      // Erasing previews as the surface the pixel is about to become, since the
      // eraser has no colour of its own to show.
      style={
        {
          ...style,
          '--pixel-active': PIXEL_PALETTE[color] ?? 'var(--color-surface)',
        } as CSSProperties
      }
      {...props}
    >
      <div className={slots.header()}>
        {/* Where the pointer or the keyboard is, in the grid's own coordinates,
         * and the header's whole content. Its real work is for the keyboard:
         * arrowing across the artboard otherwise moves nothing but a focus
         * ring. Hidden from screen readers, which already hear the position
         * from the cell they are on.
         *
         * Empty when the grid has no cursor, rather than a placeholder: the
         * header is a fixed height, so nothing moves when a reading appears,
         * and a dash would only be one more thing to decipher. */}
        <span aria-hidden="true" className={slots.readout()}>
          {cursor !== null &&
            `${(cursor % PIXEL_GRID_SIZE) + 1}, ${
              Math.floor(cursor / PIXEL_GRID_SIZE) + 1
            }`}
        </span>
        <Button
          variant="ghost"
          size="md"
          aria-label={clearLabel}
          title={clearLabel}
          className={slots.clear()}
          // Nothing to undo once the grid is empty, and an always-live button
          // next to a blank canvas reads as if it did something.
          disabled={disabled || sprite === empty}
          onClick={() => setSprite(empty)}
        >
          <Trash2Icon className="size-4.5" aria-hidden="true" />
        </Button>
      </div>
      <PixelCanvas
        value={sprite}
        onPaint={handlePaint}
        onCursorChange={setCursor}
        disabled={disabled}
        label={canvasLabel}
        colorLabels={colorLabels}
        transparentLabel={transparentLabel}
        className={slots.canvas()}
        cellClassName={slots.cell()}
        rulesClassName={slots.rules()}
      />
      <PixelPalette
        value={color}
        onChange={setColor}
        disabled={disabled}
        label={paletteLabel}
        colorLabels={colorLabels}
        transparentLabel={transparentLabel}
        className={slots.palette()}
        swatchClassName={slots.swatch()}
      />
    </div>
  );
}
