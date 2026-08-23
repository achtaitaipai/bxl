import type { ComponentProps, CSSProperties, KeyboardEvent } from 'react';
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
  fillRegion,
  mirrorSprite,
  normalizeSprite,
  paintPixels,
  PIXEL_COLOR_NAMES,
  PIXEL_GRID_SIZE,
  PIXEL_PALETTE,
  rotateSprite,
  translateSprite,
} from '#components/pixel-editor/palette';
import { PixelCanvas } from '#components/pixel-editor/pixel-canvas';
import { PixelPalette } from '#components/pixel-editor/pixel-palette';
import { randomSprite } from '#components/pixel-editor/random-sprite';
import type { PixelTool } from '#components/pixel-editor/pixel-toolbar';
import { PixelToolbar } from '#components/pixel-editor/pixel-toolbar';
import { useControllableValue } from '#components/pixel-editor/use-controllable-value';
import { useHistory } from '#components/pixel-editor/use-history';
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
 * The editor is drawn as one instrument, and `layout` says how it is set down.
 *
 * `boxed` is the field: a header, the artboard, a palette deck, divided by the
 * same 1px rule the rest of the system uses for a border. The frame is the
 * point — an artboard whose transparent pixels are near-white has no edge of
 * its own, and without one it dissolves into the page. There is no size axis:
 * the editor fills the width it is given and the grid squares itself off from
 * there, so a parent picks the size with a `max-w-*`, a column or a grid cell.
 * That also lets the palette use the full width when there is one and fold onto
 * a second row when there is not.
 *
 * `stage` is the screen: the same parts, taken off the frame and set around the
 * artboard, which is then sized by whatever room is left rather than by a
 * column. The decks are the only boxes with an edge, and they float over the
 * page on a wide screen and stack under the drawing on a narrow one — where an
 * instrument's controls belong on a phone, within reach of a thumb.
 *
 * Fullscreen belongs to `boxed` alone, and it is the wrapper's business rather
 * than the frame's: the editor keeps taking the width it is given, and what
 * changes is the box giving it. A stage is already the whole screen.
 */
export const pixelEditorVariants = tv({
  slots: {
    // Nothing at all until fullscreen: `display: contents` leaves the wrapper
    // out of the layout entirely, so an editor in a flex row or a grid cell
    // sits where it would with no wrapper around it.
    backdrop: 'contents',
    root: 'data-disabled:pointer-events-none data-disabled:opacity-50',
    header: '',
    readout:
      'px-3 text-label tracking-[0.08em] tabular-nums text-muted-foreground',
    actions: '',
    action: 'w-10 px-0',
    toolbar: '',
    toolGroup: 'flex items-center',
    divider: 'shrink-0 bg-border',
    toolAction: 'h-10 w-10 px-0',
    // The stage's own four: the room the artboard is measured against, the
    // square it takes there, and the two decks that are boxes of their own.
    // Empty in a boxed editor, which has none of them.
    stage: '',
    plate: '',
    decks: '',
    paletteDock: '',
    toolButton: [
      'h-10 w-10 px-0',
      // The same reading as the palette's chosen swatch — a frame in the
      // foreground colour — rather than a fill, which at ghost weight is what
      // hover already looks like.
      'aria-checked:bg-muted aria-checked:inset-ring-2 aria-checked:inset-ring-foreground',
    ],
    canvas: [
      'relative grid aspect-square w-full grid-rows-8 pixel-checkerboard',
      // The two classes the whole mobile story rests on: without `touch-none`
      // a finger drag scrolls the page instead of drawing, and without
      // `select-none` a long press starts selecting text mid-stroke.
      'touch-none select-none',
      // A refused drawing says so on itself. An outline rather than a border or
      // a ring: it is painted outside the box and takes no room, so an artboard
      // measured against the space it was given does not change size on being
      // told it is empty. Offset, so the red is around the drawing and not one
      // more thing drawn on it.
      'aria-invalid:outline-2 aria-invalid:outline-offset-2 aria-invalid:outline-destructive',
    ],
    rules: 'pointer-events-none absolute inset-0 pixel-rules',
    cell: [
      'relative aspect-square outline-none',
      // The preview: the pixel wears the colour it is about to be painted, at
      // enough opacity to read over whatever is already there. On a 64-pixel
      // sprite the cells are large enough that guessing which one the pointer
      // is in is the editor's one real ambiguity. What triggers it is the
      // `tool` variant's business — see there.
      'after:pointer-events-none after:absolute after:inset-0',
      'after:bg-[var(--pixel-active)] after:opacity-0',
      'after:transition-opacity after:duration-75',
      // Inset, and raised over the rules overlay, which is painted above every
      // cell and would otherwise cross the ring.
      'focus-visible:z-10 focus-visible:inset-ring-2 focus-visible:inset-ring-ring',
    ],
    palette: '',
    swatch: [
      'cursor-pointer rounded-field outline-none',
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
    layout: {
      boxed: {
        root: [
          'flex w-full flex-col border border-border bg-surface',
          // The palette lays itself out against the editor's width, not the
          // viewport's — the same editor is a phone-wide field on one page and
          // a narrow sidebar control on another.
          '@container',
        ],
        header: 'flex h-10 shrink-0 items-center border-b border-border',
        // The controls sit together at the far end, the readout at the other.
        // No rules between them: the header holds two icons and one reading,
        // and a divider would be separating nothing. The frame is what anchors
        // them.
        actions: 'ml-auto flex h-full items-center',
        // Square, so a lone icon gets a touch target rather than the padding
        // `Button` sizes for a label — and the header's own height rather than
        // the size's, since a 40px button in a 40px *bordered* header overflows
        // it by the border and paints its hover over the rule underneath.
        action: 'h-full',
        // A second bar, for the things that change the drawing rather than the
        // way it is looked at. It wraps rather than scrolls: nine square
        // controls want 360px, which the narrowest column this editor is used
        // in does not always have. A second line still reads as a toolbar; a
        // scrollbar under nine icons reads as a bug, and hides half of them
        // besides.
        toolbar:
          'flex min-h-10 shrink-0 flex-wrap items-center border-b border-border',
        toolGroup: 'h-10',
        // Between the groups only. The header carries none because it holds one
        // group of controls; three of them in a row have to be told apart, and
        // a gap wide enough to do that on its own would push the last group off
        // a narrow bar.
        divider: 'mx-1 h-5 w-px',
        // Two counts, and no `auto-fit`. Eleven is prime, so a track count
        // derived from the available width lands on a ragged tail at almost
        // every size — 9 + 2, or a single orphan on a third row, which reads as
        // a bug rather than as a wrap. Six is the one count that breaks eleven
        // evenly enough to look deliberate, and it holds a 32px swatch down to
        // the narrowest column the editor is used in. Past 30rem all eleven fit
        // on one line at that size, which is where the palette lines up with
        // the artboard above it.
        palette:
          'grid grid-cols-6 gap-2 border-t border-border p-3 @min-[30rem]:grid-cols-11',
        swatch: 'aspect-square w-full',
      },
      /*
       * The decks come off the frame and are set around the artboard.
       *
       * One column on a narrow screen — the drawing, then the decks under it,
       * in the order a hand reaches for them — and the same three boxes pinned
       * to the edges of the room from `sm` up, where there is width beside the
       * artboard to pin them to. `absolute` is what takes them out of the flow
       * there, which is what leaves the stage the whole height to measure
       * against; the padding on the stage is the room they are given back.
       *
       * The decks are `bg-surface` over the page's own ground rather than
       * transparent: they sit over the drawing's drop shadow at the edges, and
       * a dock one can see the artboard through reads as a smudge on it.
       */
      stage: {
        /*
         * A floor under the room, because « whatever is left » runs out before
         * the screen does: a phone held sideways leaves some 160px under the
         * cartel, and the decks take most of that. Below this the stage stops
         * shrinking and the page scrolls instead — an artboard nobody can aim
         * at is worse than one that has to be scrolled to, which is the same
         * trade the boxed editor's own floor makes.
         *
         * 26rem is what the tool deck standing on its side actually measures:
         * nine controls and three rules. Any less and a deck centred on the
         * room overflows it at both ends, and the top of it lands in whatever
         * the page put above the editor. Below `sm` no deck stands on its side,
         * so the floor is lower — see it on `root`.
         *
         * It is also what a caller laying the stage out as a flex item needs
         * instead of a `min-h-0` of its own: a definite minimum is what lifts
         * `min-height: auto` off a flex item, so this floor is what lets the
         * stage shrink at all. A caller adding one would merge this one away.
         */
        root: [
          'relative flex h-full w-full flex-col items-center',
          // The gutter is the drawing's on a phone: every millimetre of air
          // around the decks is one the artboard does not get, and the decks
          // are a bar the width of the screen either way.
          'gap-1 p-1 sm:gap-2 sm:p-2',
          // 20rem rather than 26rem below `sm`, because the number is what the
          // decks measure and they no longer stand on their side there: one row
          // of controls and one of swatches, some 6rem together. The floor is
          // still an artboard nobody can aim at — 14rem of it — rather than a
          // guess at the screen.
          'min-h-[20rem] sm:min-h-[26rem]',
        ],
        // `container-type: size` rather than the usual inline one: the artboard
        // is square and has to be capped by whichever of the two runs out
        // first, so the height has to be queryable too. It is a definite height
        // — `flex-1` off a root that has one — which is what that container
        // type requires. The units resolve against the content box, so the
        // padding below is subtracted for free.
        stage:
          'flex min-h-0 w-full flex-1 items-center justify-center [container-type:size] sm:px-20 sm:pb-20',
        plate: 'w-[min(100cqw,100cqh)]',
        /*
         * One deck on a phone, two on a wide screen.
         *
         * The controls are the same either way, and the difference is only how
         * many boxes they are drawn in: two docks stacked under a 390px
         * artboard cost a border, a gap and a row of height each, which the
         * drawing is what pays for. So this box is the deck there, and the two
         * inside it are `display: contents` — their groups flow into it and
         * wrap as one bar. From `sm` up it is the boxes that are real and this
         * one that disappears.
         */
        decks:
          'flex w-full items-center justify-center border border-border bg-surface sm:contents',
        /*
         * The three decks below are pinned by opposite insets and centred with
         * an auto margin, rather than by `left-1/2` and a translate: an
         * absolutely positioned box offset from one edge only is laid out in
         * what is left of the room from that edge, so the palette deck came out
         * half the width and wrapped in two — a translate moves it afterwards,
         * and cannot give the width back.
         */
        toolbar: [
          'contents',
          'sm:absolute sm:inset-y-0 sm:left-4 sm:my-auto sm:flex sm:h-fit sm:w-10 sm:flex-col sm:flex-wrap sm:items-center sm:justify-center',
          'sm:border sm:border-border sm:bg-surface',
        ],
        actions: [
          'contents',
          'sm:absolute sm:inset-y-0 sm:right-4 sm:my-auto sm:flex sm:h-fit sm:w-10 sm:flex-col sm:items-center sm:justify-center',
          'sm:border sm:border-border sm:bg-surface',
        ],
        // A share of the row rather than a fixed square, below `sm`: eleven
        // 40px controls and three rules want 467px and the phone has 375. They
        // keep their height — a 40px target is what a thumb aims at — and give
        // up the width they were only padding with. `basis-0` and `grow` rather
        // than `flex-1`, whose shorthand would fight `Button`'s own `shrink-0`
        // for which of the two the browser applies last.
        action: 'h-10 min-w-0 shrink grow basis-0 sm:grow-0 sm:basis-auto',
        toolAction: 'min-w-0 shrink grow basis-0 sm:grow-0 sm:basis-auto',
        toolButton: 'min-w-0 shrink grow basis-0 sm:grow-0 sm:basis-auto',
        /*
         * `contents` on a phone, so the four groups stop being boxes and their
         * controls become items of the deck itself. That is what lets the row
         * divide the width evenly between eleven controls instead of between
         * four groups of one, two and three — and what stops it wrapping onto
         * a second row, which is a row the drawing was paying for.
         */
        toolGroup: 'contents sm:flex sm:h-auto sm:w-10 sm:flex-col',
        divider: 'mx-1 h-5 w-px shrink-0 sm:mx-auto sm:my-1 sm:h-px sm:w-5',
        /*
         * The width is stated rather than left to the four characters that are
         * always in there: this deck is centred on the stage rather than pinned
         * to the corner of a header, so anything that changes the reading's
         * width slides every swatch beside it half that distance. `ch` and a
         * little over, the face being monospace and the label tracked.
         *
         * Gone on a phone: the deck is already two rows of swatches there, and
         * a reading that exists for the arrow keys is not worth a third.
         */
        readout: 'hidden w-[5ch] px-0 sm:inline-block',
        paletteDock: [
          'flex w-full max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-2',
          'border border-border bg-surface px-1 py-1.5 sm:px-3 sm:py-2',
          'sm:absolute sm:inset-x-0 sm:bottom-4 sm:mx-auto sm:w-fit',
        ],
        /*
         * Eleven tracks on a phone, and the flex row of the wide screen from
         * `sm` up.
         *
         * A grid there for the same reason the deck above dissolved its groups:
         * eleven 32px swatches and their gaps want 472px, so a row that wraps
         * is a row and a bit — two rows of height for eleven squares. Eleven
         * tracks of an eleventh each is one row at any width, the swatches
         * shrinking to whatever the phone has rather than falling off it.
         */
        palette:
          'grid w-full grid-cols-11 gap-1 sm:flex sm:w-auto sm:flex-wrap sm:justify-center sm:gap-2',
        // A track's share below `sm`, capped at the fixed square the wide
        // screen sets down: past 30rem or so the deck is as wide as its
        // swatches again, not the other way round. Centred in the track it no
        // longer fills, or the cap would leave every swatch against the left of
        // its own and the row would read as unevenly spaced.
        swatch: 'mx-auto aspect-square w-full max-w-8 sm:mx-0 sm:size-8',
      },
    },
    /*
     * What the pointer is about to do, said by the cursor and by what lights
     * up under it.
     *
     * The three differ in what « about to be painted » even means. The pen
     * paints the cell under the pointer, so hover is the preview. The bucket
     * paints a region the hovered cell says nothing about, so the preview is
     * the region, marked on the cells the editor works out and handed down as
     * `data-preview`. The move tool paints nothing at all — a tinted cell under
     * it would promise a colour that is never coming.
     */
    tool: {
      pen: { cell: 'cursor-crosshair hover:after:opacity-70' },
      fill: { cell: 'cursor-cell data-preview:after:opacity-70' },
      move: { cell: 'cursor-move' },
    },
    fullscreen: {
      true: {
        backdrop: [
          'fixed inset-0 z-50 bg-background p-4',
          // The editor is a square plus three decks, so height is what runs out
          // first: one centred column, as wide as the viewport allows but never
          // wider than the height left once the header, the toolbar and the
          // palette have taken theirs. `overflow-auto` is the safety valve,
          // since that allowance is an estimate and both the toolbar and the
          // palette wrap on a narrow screen.
          'grid grid-cols-[min(100%,calc(100dvh-12.5rem))] content-center justify-center',
          'overflow-auto overscroll-contain',
        ],
      },
    },
  },
  // The editor always says which tool is in hand, so the tool default is for
  // the other caller: `pixelEditorVariants` is exported, and a slot list asked
  // for without one would come back with cells that have no cursor and no
  // preview at all. The pen is what the editor itself opens on, and the frame
  // is how it is set down unless a screen asks for the stage.
  defaultVariants: { layout: 'boxed', tool: 'pen' },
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
  /**
   * How the instrument is set down — a bordered field in a form, or a whole
   * screen with the decks around the artboard. See `pixelEditorVariants`.
   */
  layout?: 'boxed' | 'stage';
  /** Overridable so the wording can come from the app's own translations. */
  canvasLabel?: string;
  paletteLabel?: string;
  clearLabel?: string;
  /** The toggles keep one label in both states; `aria-pressed` carries the rest. */
  gridLabel?: string;
  fullscreenLabel?: string;
  transparentLabel?: string;
  /** Names the tool group; the three below name its members. */
  toolsLabel?: string;
  penLabel?: string;
  fillLabel?: string;
  moveLabel?: string;
  undoLabel?: string;
  redoLabel?: string;
  rotateLabel?: string;
  /** Named after the motion: « horizontal » swaps left and right. */
  mirrorHorizontalLabel?: string;
  mirrorVerticalLabel?: string;
  randomLabel?: string;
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
  layout = 'boxed',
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
  toolsLabel = 'Tool',
  penLabel = 'Pen',
  fillLabel = 'Fill',
  moveLabel = 'Move',
  undoLabel = 'Undo',
  redoLabel = 'Redo',
  rotateLabel = 'Rotate',
  mirrorHorizontalLabel = 'Mirror horizontally',
  mirrorVerticalLabel = 'Mirror vertically',
  randomLabel = 'Random drawing',
  colorLabels = PIXEL_COLOR_NAMES,
  cellLabel = ({ row, column, color }) =>
    `Row ${row}, column ${column}, ${color}`,
  className,
  style,
  // Pulled out of `props` for the same reason `style` is: the editor puts its
  // own on the frame, and a spread would drop it for whichever the caller
  // passed — here silently taking the undo shortcut with it.
  onKeyDown,
  ...props
}: PixelEditorProps) {
  const [sprite, setSprite] = useControllableValue(
    value === undefined ? undefined : normalizeSprite(value),
    normalizeSprite(defaultValue ?? createEmptySprite()),
    onValueChange,
  );
  const history = useHistory(sprite, setSprite);
  // The active colour is the component's own business: keeping it internal is
  // what lets the editor be dropped in with nothing but a `defaultValue`. The
  // tool is the same kind of thing, and forgotten on unmount for the same
  // reason `fullscreen` is — it describes the hand, not the drawing.
  const [color, setColor] = useState(0);
  const [tool, setTool] = useState<PixelTool>('pen');
  const [cursor, setCursor] = useState<number | null>(null);
  /*
   * The drawing as the move gesture found it.
   *
   * Every frame of the drag is computed from this and never from the frame
   * before it: translating by one cell eight times and translating by eight
   * once have to agree, and on a wrapping grid they only do if the whole
   * distance is applied at once. It is also what makes the drag one undo step
   * rather than one per cell crossed.
   */
  const dragged = useRef<{ origin: number; sprite: Sprite } | null>(null);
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

    // The overlay's own Escape, for when there was no API to hand it to. The
    // DOM event, spelled out: `KeyboardEvent` in this file is React's, which
    // the editor's own shortcuts take.
    const close = (event: globalThis.KeyboardEvent) => {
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

  const slots = pixelEditorVariants({ fullscreen, layout, tool });

  /*
   * Where each tool says what its gesture means, and the only place any of them
   * is spelled out — the canvas reports a press, a trail and a release, and
   * knows nothing of pens or buckets.
   */
  const handleStrokeStart = (position: number) => {
    history.open();

    if (tool === 'pen') {
      history.amend((current) => paintPixels(current, [position], color));
    }

    if (tool === 'fill') {
      history.amend((current) =>
        paintPixels(current, fillRegion(current, position), color),
      );
    }

    // Nothing is painted yet: the move tool only takes the snapshot the rest of
    // the drag is measured from. `history.current()` rather than `sprite`,
    // which is what the last render was handed — the same reason every change
    // above is written as a function of the value in hand.
    if (tool === 'move') {
      dragged.current = { origin: position, sprite: history.current() };
    }
  };

  const handlePaint = (positions: readonly number[]) => {
    if (tool === 'pen') {
      history.amend((current) => paintPixels(current, positions, color));

      return;
    }

    if (tool !== 'move') return;

    const drag = dragged.current;
    // The trail is interpolated for the pen's benefit; a move only cares where
    // the pointer has got to.
    const position = positions.at(-1);

    if (!drag || position === undefined) return;

    history.amend(() =>
      translateSprite(
        drag.sprite,
        (position % PIXEL_GRID_SIZE) - (drag.origin % PIXEL_GRID_SIZE),
        Math.floor(position / PIXEL_GRID_SIZE) -
          Math.floor(drag.origin / PIXEL_GRID_SIZE),
      ),
    );
  };

  const handleStrokeEnd = () => {
    dragged.current = null;
    history.seal();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);

    // Scoped to the editor rather than to the window, which is the whole point:
    // the title field sits right above this one in the form, and Ctrl+Z there
    // has to keep undoing the typing.
    if (!(event.metaKey || event.ctrlKey)) return;

    const key = event.key.toLowerCase();
    // Ctrl+Y is the other redo, the one Windows writes. Under Ctrl only and
    // never under Cmd: on macOS that combination is the browser's own history,
    // and an editor has no business taking a window shortcut off it.
    const redoing =
      (key === 'z' && event.shiftKey) || (key === 'y' && event.ctrlKey);
    const undoing = key === 'z' && !event.shiftKey;

    if (!undoing && !redoing) return;

    // Otherwise the browser undoes something of its own on the way past.
    event.preventDefault();
    (redoing ? history.redo : history.undo)();
  };

  const empty = createEmptySprite();

  /* Where the pointer or the keyboard is, in the grid's own coordinates. Its
   * real work is for the keyboard: arrowing across the artboard otherwise moves
   * nothing but a focus ring. Hidden from screen readers, which already hear
   * the position from the cell they are on.
   *
   * A pair of dashes when the grid has no cursor, rather than nothing at all:
   * the reading is then a fixture of the deck that says « no position » instead
   * of a thing that comes and goes, and the two numbers appear where a reader
   * has already seen something to read. */
  const readout = (
    <span aria-hidden="true" className={slots.readout()}>
      {cursor === null
        ? '-, -'
        : `${(cursor % PIXEL_GRID_SIZE) + 1}, ${
            Math.floor(cursor / PIXEL_GRID_SIZE) + 1
          }`}
    </span>
  );

  /* The controls for the way the artboard is looked at rather than for what is
   * drawn on it. Toggle buttons, not checkboxes: `aria-pressed` is what says
   * which way they are, so a label stays the same in both states and only the
   * icon changes. */
  const viewActions = (
    <>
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
      {/* Not on a stage, which is already the whole screen: a button offering
          the room the page has just given would take one away. */}
      {layout === 'boxed' && (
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
      )}
      <Button
        variant="ghost"
        size="md"
        aria-label={clearLabel}
        title={clearLabel}
        className={slots.action()}
        // A live button next to a blank canvas reads as if it did something,
        // and there is nothing left for this one to do.
        disabled={disabled || sprite === empty}
        onClick={() => history.commit(() => empty)}
      >
        <Trash2Icon className="size-4.5" aria-hidden="true" />
      </Button>
    </>
  );

  const toolbar = (
    <PixelToolbar
      tool={tool}
      onToolChange={setTool}
      onUndo={history.undo}
      onRedo={history.redo}
      canUndo={history.canUndo}
      canRedo={history.canRedo}
      onRotate={() => history.commit(rotateSprite)}
      onMirror={(axis) =>
        history.commit((current) => mirrorSprite(current, axis))
      }
      // The same reading as the clear button above, from the same value.
      canTransform={sprite !== empty}
      // A commit like any other, so the drawing it replaces is one Ctrl+Z
      // away — which is what lets the button be pressed again and again.
      onRandom={() => history.commit(() => randomSprite())}
      disabled={disabled}
      toolsLabel={toolsLabel}
      toolLabels={{ pen: penLabel, fill: fillLabel, move: moveLabel }}
      undoLabel={undoLabel}
      redoLabel={redoLabel}
      rotateLabel={rotateLabel}
      mirrorHorizontalLabel={mirrorHorizontalLabel}
      mirrorVerticalLabel={mirrorVerticalLabel}
      randomLabel={randomLabel}
      className={slots.toolbar()}
      groupClassName={slots.toolGroup()}
      actionClassName={slots.toolAction()}
      toolClassName={slots.toolButton()}
      dividerClassName={slots.divider()}
    />
  );

  const canvas = (
    <PixelCanvas
      value={sprite}
      tool={tool}
      onStrokeStart={handleStrokeStart}
      onStrokeEnd={handleStrokeEnd}
      onPaint={handlePaint}
      // One press, one cell, one step — the same as any other one-shot, and
      // what an author expects to take back after pressing an arrow.
      onNudge={(columns, rows) =>
        history.commit((current) => translateSprite(current, columns, rows))
      }
      // The region the bucket would cover, so the cell under the pointer is
      // not the only thing saying what a press is about to do.
      preview={
        tool === 'fill' && cursor !== null
          ? fillRegion(sprite, cursor)
          : undefined
      }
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
  );

  const palette = (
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
  );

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
        onKeyDown={handleKeyDown}
        {...props}
      >
        {layout === 'stage' ? (
          // The drawing first, and the decks after it: that is the reading
          // order on a phone, where they stack under it, and the order a
          // screen reader hears either way. The three decks are the same
          // three the frame holds, in the same order.
          <>
            <div className={slots.stage()}>
              <div className={slots.plate()}>{canvas}</div>
            </div>
            <div className={slots.decks()}>
              {toolbar}
              <div className={slots.actions()}>{viewActions}</div>
            </div>
            <div className={slots.paletteDock()}>
              {readout}
              {palette}
            </div>
          </>
        ) : (
          <>
            <div className={slots.header()}>
              {readout}
              <div className={slots.actions()}>{viewActions}</div>
            </div>
            {toolbar}
            {canvas}
            {palette}
          </>
        )}
      </div>
    </div>
  );
}
