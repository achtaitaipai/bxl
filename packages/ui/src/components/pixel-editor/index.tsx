import type { ComponentProps, CSSProperties } from 'react';
import { useEffect, useRef, useState } from 'react';

import {
  Grid2x2Icon,
  Grid2x2XIcon,
  Maximize2Icon,
  Minimize2Icon,
  Trash2Icon,
} from 'lucide-react';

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
import { useStoredFlag } from '#components/pixel-editor/use-stored-flag';
import { tv } from '#lib/tv';

/**
 * The rules are a way of looking at the artboard, not part of the drawing, so
 * the choice is remembered per browser and shared by every editor on the page
 * rather than travelling with the value. One key, spelled out here: the
 * component owns the preference, and a caller has nothing to wire up.
 */
const RULES_STORAGE_KEY = 'ui:pixel-editor:rules';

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
 *
 * Fullscreen is the one exception, and it is the wrapper's business rather than
 * the frame's: the editor keeps taking the width it is given, and what changes
 * is the box giving it.
 */
export const pixelEditorVariants = tv({
  slots: {
    // Nothing at all until fullscreen: `display: contents` leaves the wrapper
    // out of the layout entirely, so an editor in a flex row or a grid cell
    // sits where it would with no wrapper around it.
    backdrop: 'contents',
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
    // The controls sit together at the far end, the readout at the other. No
    // rules between them: the header holds two icons and one reading, and a
    // divider would be separating nothing. The frame is what anchors them.
    actions: 'ml-auto flex h-full items-center',
    // Square, so a lone icon gets a touch target rather than the padding
    // `Button` sizes for a label — and the header's own height rather than the
    // size's, since a 40px button in a 40px *bordered* header overflows it by
    // the border and paints its hover over the rule underneath.
    action: 'h-full w-10 px-0',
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
  variants: {
    fullscreen: {
      true: {
        backdrop: [
          'fixed inset-0 z-50 bg-background p-4',
          // The editor is a square plus two decks, so height is what runs out
          // first: one centred column, as wide as the viewport allows but never
          // wider than the height left once the header and the palette have
          // taken theirs. `overflow-auto` is the safety valve, since that
          // allowance is an estimate and the palette wraps on a narrow screen.
          'grid grid-cols-[min(100%,calc(100dvh-10rem))] content-center justify-center',
          'overflow-auto overscroll-contain',
        ],
      },
    },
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
  /** The toggles keep one label in both states; `aria-pressed` carries the rest. */
  gridLabel?: string;
  fullscreenLabel?: string;
  transparentLabel?: string;
  /** Index-aligned with `PIXEL_PALETTE` — ten names, in palette order. */
  colorLabels?: readonly string[];
  /**
   * Names one cell of the artboard, which is all a screen reader has to place
   * itself in the grid. A function rather than a template string because word
   * order is not the same in every language. Row and column are 1-based.
   */
  cellLabel?: (position: {
    row: number;
    column: number;
    color: string;
  }) => string;
};

export function PixelEditor({
  value,
  defaultValue,
  onValueChange,
  disabled,
  // Pulled out of `props` rather than spread with it: these describe the
  // control, and the control here is the artboard — the frame around it is a
  // plain `div` a screen reader has no reason to stop on. `Field` hands them
  // over directly, having no Ark part to wire this one through.
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  'aria-errormessage': errorMessageId,
  canvasLabel = 'Sprite',
  paletteLabel = 'Color',
  clearLabel = 'Clear',
  gridLabel = 'Grid',
  fullscreenLabel = 'Fullscreen',
  transparentLabel = 'Transparent',
  colorLabels = PIXEL_COLOR_NAMES,
  cellLabel = ({ row, column, color }) =>
    `Row ${row}, column ${column}, ${color}`,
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
  const [rules, setRules] = useStoredFlag(RULES_STORAGE_KEY, true);
  // A mode rather than a preference, so it is not remembered: nobody wants to
  // open a page and find one field covering it.
  const [fullscreen, setFullscreen] = useState(false);
  const backdropRef = useRef<HTMLDivElement>(null);

  /*
   * Two fullscreens, one state. The overlay is what actually covers the page,
   * and the Fullscreen API is asked for on top of it — it is what takes the
   * browser's own chrome away, which is the difference between a big editor and
   * a screen to draw on.
   *
   * Asked for from an effect rather than from the click, because the request
   * has to land on an element that is already laid out: the wrapper is
   * `display: contents` until the state flips, and a box that generates none is
   * not one the browser can put fullscreen. The user activation from the click
   * is still live a frame later, which is what the API actually requires.
   *
   * Refused outright on iOS, where only a video may go fullscreen. Nothing to
   * do about it and nothing to report: the overlay stands on its own, which is
   * why it is not conditioned on the API in the first place.
   */
  useEffect(() => {
    if (!fullscreen) return;

    const backdrop = backdropRef.current;

    void backdrop?.requestFullscreen().catch(() => undefined);

    // Leaving through the browser — Escape, F11, the tab losing it — has to
    // bring the overlay down with it, or the page stays covered by an editor
    // nothing put there.
    const sync = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };

    // The overlay's own Escape, for when there was no API to hand it to.
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullscreen(false);
    };

    document.addEventListener('fullscreenchange', sync);
    window.addEventListener('keydown', close);

    return () => {
      document.removeEventListener('fullscreenchange', sync);
      window.removeEventListener('keydown', close);

      if (document.fullscreenElement === backdrop)
        void document.exitFullscreen();
    };
  }, [fullscreen]);

  const slots = pixelEditorVariants({ fullscreen });

  const handlePaint = (positions: readonly number[]) => {
    const next = paintPixels(sprite, positions, color);

    if (next !== sprite) setSprite(next);
  };

  const empty = createEmptySprite();

  return (
    <div ref={backdropRef} className={slots.backdrop()}>
      <div
        data-disabled={disabled || undefined}
        className={slots.root({ class: className })}
        // Inherited by every cell, which is where the hover preview reads it.
        // Erasing previews as the surface the pixel is about to become, since
        // the eraser has no colour of its own to show.
        style={
          {
            ...style,
            '--pixel-active': PIXEL_PALETTE[color] ?? 'var(--color-surface)',
          } as CSSProperties
        }
        {...props}
      >
        <div className={slots.header()}>
          {/* Where the pointer or the keyboard is, in the grid's own
           * coordinates. Its real work is for the keyboard: arrowing across the
           * artboard otherwise moves nothing but a focus ring. Hidden from
           * screen readers, which already hear the position from the cell they
           * are on.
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
          <div className={slots.actions()}>
            {/* Toggle buttons, not checkboxes: `aria-pressed` is what says which
             * way they are, so a label stays the same in both states and only
             * the icon changes. */}
            <Button
              variant="ghost"
              size="md"
              aria-pressed={rules}
              aria-label={gridLabel}
              title={gridLabel}
              className={slots.action()}
              disabled={disabled}
              onClick={() => setRules(!rules)}
            >
              {rules ? (
                <Grid2x2Icon className="size-4.5" aria-hidden="true" />
              ) : (
                <Grid2x2XIcon className="size-4.5" aria-hidden="true" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="md"
              aria-pressed={fullscreen}
              aria-label={fullscreenLabel}
              title={fullscreenLabel}
              className={slots.action()}
              disabled={disabled}
              onClick={() => setFullscreen(!fullscreen)}
            >
              {fullscreen ? (
                <Minimize2Icon className="size-4.5" aria-hidden="true" />
              ) : (
                <Maximize2Icon className="size-4.5" aria-hidden="true" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="md"
              aria-label={clearLabel}
              title={clearLabel}
              className={slots.action()}
              // Nothing to undo once the artboard is empty, and a live button
              // next to a blank canvas reads as if it did something.
              disabled={disabled || sprite === empty}
              onClick={() => setSprite(empty)}
            >
              <Trash2Icon className="size-4.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
        <PixelCanvas
          value={sprite}
          onPaint={handlePaint}
          onCursorChange={setCursor}
          disabled={disabled}
          rules={rules}
          label={canvasLabel}
          describedBy={describedBy}
          invalid={invalid}
          errorMessageId={errorMessageId}
          colorLabels={colorLabels}
          transparentLabel={transparentLabel}
          cellLabel={cellLabel}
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
    </div>
  );
}
