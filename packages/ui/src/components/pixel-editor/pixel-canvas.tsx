import type {
  AriaAttributes,
  FocusEvent,
  KeyboardEvent,
  PointerEvent,
} from 'react';
import { useRef, useState } from 'react';

import type { Sprite } from '#components/pixel-editor/palette';
import {
  colorAt,
  decodePixel,
  PIXEL_GRID_SIZE,
} from '#components/pixel-editor/palette';
import type { PixelTool } from '#components/pixel-editor/pixel-toolbar';

const ROWS = Array.from({ length: PIXEL_GRID_SIZE }, (_, row) => row);

const clamp = (value: number) =>
  Math.min(PIXEL_GRID_SIZE - 1, Math.max(0, value));

const ARROWS: Record<string, { row: number; column: number } | undefined> = {
  ArrowUp: { row: -1, column: 0 },
  ArrowDown: { row: 1, column: 0 },
  ArrowLeft: { row: 0, column: -1 },
  ArrowRight: { row: 0, column: 1 },
};

/**
 * Every pixel of the segment between two positions, start excluded (it was
 * painted by the move that landed on it) and end included.
 *
 * Pointer moves are sampled, not continuous: a quick swipe reports a jump of
 * several cells at once, and painting only where the events happen to land
 * leaves the stroke dotted. Bresenham fills in what the pointer skipped over.
 */
function segment(from: number, to: number) {
  let column = from % PIXEL_GRID_SIZE;
  let row = Math.floor(from / PIXEL_GRID_SIZE);

  const targetColumn = to % PIXEL_GRID_SIZE;
  const targetRow = Math.floor(to / PIXEL_GRID_SIZE);

  const stepColumn = Math.sign(targetColumn - column);
  const stepRow = Math.sign(targetRow - row);
  const spanColumn = Math.abs(targetColumn - column);
  const spanRow = -Math.abs(targetRow - row);

  let error = spanColumn + spanRow;
  const positions: number[] = [];

  while (column !== targetColumn || row !== targetRow) {
    const doubled = 2 * error;

    if (doubled >= spanRow) {
      error += spanRow;
      column += stepColumn;
    }

    if (doubled <= spanColumn) {
      error += spanColumn;
      row += stepRow;
    }

    positions.push(row * PIXEL_GRID_SIZE + column);
  }

  return positions;
}

export type PixelCanvasProps = {
  value: Sprite;
  /**
   * Which tool is in hand. The canvas does not know what any of them *do* — it
   * reports gestures and the editor decides — but it does have to know which
   * one to shape the cursor for, and whether the arrow keys are moving a focus
   * ring or the drawing itself.
   */
  tool: PixelTool;
  /**
   * The press landed on `position`, and the gesture it starts is what one undo
   * step is drawn around. What it means is the caller's business: the pen
   * paints that pixel, the bucket floods from it, the move tool remembers it.
   */
  onStrokeStart?: (position: number) => void;
  /** The gesture is over. Paired with `onStrokeStart`, once each. */
  onStrokeEnd?: () => void;
  /**
   * Handed every pixel a stroke crossed since the last call, in one array: a
   * caller applying them one at a time would read the same stale sprite for
   * each and keep only the last.
   */
  onPaint: (positions: readonly number[]) => void;
  /**
   * An arrow key, while the move tool is in hand — where the roving focus has
   * nothing to designate, since what moves is the whole drawing.
   */
  onNudge?: (columns: number, rows: number) => void;
  /**
   * The cells the next press would affect, outlined under the pointer. The
   * bucket's region: a single hovered pixel says nothing about how far a fill
   * would run.
   */
  preview?: readonly number[];
  /**
   * The pixel the pointer is over or the keyboard is on, and `null` once the
   * grid has neither. The canvas knows it either way — it is what the hover
   * preview is drawn from — so reporting it costs nothing and is what lets the
   * editor show a position readout.
   */
  onCursorChange?: (position: number | null) => void;
  disabled?: boolean;
  /** Whether the guide overlay is drawn over the cells. */
  rules?: boolean;
  label: string;
  /**
   * The grid is the control a surrounding field describes, so its hint and its
   * error attach here rather than to the frame around it.
   */
  describedBy?: string;
  invalid?: AriaAttributes['aria-invalid'];
  errorMessageId?: string;
  /** Index-aligned with `PIXEL_PALETTE`; anything outside it is transparent. */
  colorLabels: readonly string[];
  transparentLabel: string;
  /** Names one cell. Row and column are 1-based, as they are read aloud. */
  cellLabel: (position: {
    row: number;
    column: number;
    color: string;
  }) => string;
  className?: string;
  cellClassName?: string;
  /** The overlay that carries the rules; a sibling of the cells, above them. */
  rulesClassName?: string;
  children?: never;
};

export function PixelCanvas({
  value,
  tool,
  onStrokeStart,
  onStrokeEnd,
  onPaint,
  onNudge,
  preview,
  onCursorChange,
  disabled,
  rules = true,
  label,
  describedBy,
  invalid,
  errorMessageId,
  colorLabels,
  transparentLabel,
  cellLabel,
  className,
  cellClassName,
  rulesClassName,
}: PixelCanvasProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const drawing = useRef(false);
  // Where the current stroke last was — the anchor the next segment is drawn
  // from, and what keeps a still finger, which emits dozens of pointermove
  // events on the same cell, from bubbling up as many identical updates.
  const lastPosition = useRef<number | null>(null);
  // Roving tabindex: the grid holds a single tab stop, and the arrow keys move
  // it. Sixty-four tab stops would make the editor impossible to tab past.
  const [focused, setFocused] = useState(0);

  const cellFrom = (event: PointerEvent<HTMLDivElement>) => {
    // Derived from the grid's own box rather than from `event.target`: once the
    // pointer is captured the events all report the grid as their target, and
    // on touch they would anyway keep reporting the cell the finger started on.
    //
    // `clientLeft` / `clientWidth` rather than the rect's, because the cells
    // fill the content box while the rect measures the border box — the border
    // alone would skew the last column by most of a pixel.
    const grid = event.currentTarget;
    const rect = grid.getBoundingClientRect();

    return {
      column: Math.floor(
        ((event.clientX - rect.left - grid.clientLeft) / grid.clientWidth) *
          PIXEL_GRID_SIZE,
      ),
      row: Math.floor(
        ((event.clientY - rect.top - grid.clientTop) / grid.clientHeight) *
          PIXEL_GRID_SIZE,
      ),
    };
  };

  const positionFrom = (event: PointerEvent<HTMLDivElement>) => {
    const { row, column } = cellFrom(event);

    const outside =
      row < 0 ||
      row >= PIXEL_GRID_SIZE ||
      column < 0 ||
      column >= PIXEL_GRID_SIZE;

    return outside ? null : row * PIXEL_GRID_SIZE + column;
  };

  /**
   * The same cell, but never `null`: the pointer outside the grid is read as
   * the edge cell nearest it.
   *
   * For the move tool only, and the one place the two readings differ. Dragging
   * a whole drawing takes the finger off the artboard constantly — that is what
   * moving something to the edge looks like — and a `null` there would freeze
   * the drawing until it came back, when what it means is « keep going ».
   */
  const draggedPositionFrom = (event: PointerEvent<HTMLDivElement>) => {
    const { row, column } = cellFrom(event);

    return clamp(row) * PIXEL_GRID_SIZE + clamp(column);
  };

  const paint = (position: number | null) => {
    const from = lastPosition.current;

    if (position === null || position === from) return;

    lastPosition.current = position;
    onPaint(from === null ? [position] : segment(from, position));
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || !event.isPrimary || event.button !== 0) return;

    const position = positionFrom(event);

    if (position === null) return;

    // Capture keeps the moves coming when the finger wanders off the grid, and
    // guarantees the pointerup that ends the stroke lands here.
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    // The anchor the first segment interpolates from. The pressed cell itself
    // is not painted here: `onStrokeStart` hands it over, and what happens to
    // it depends on a tool this component knows nothing about.
    lastPosition.current = position;
    onStrokeStart?.(position);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const position = positionFrom(event);

    // Reported on every move, drawing or not: this is the hover, and the only
    // event that sees the pointer cross a cell boundary. A stroke that has
    // wandered off the captured grid reports `null` like any other miss.
    onCursorChange?.(position);

    if (!drawing.current) return;

    paint(tool === 'move' ? draggedPositionFrom(event) : position);
  };

  const endStroke = () => {
    // Guarded because the three events that end a stroke can fire in sequence
    // for the same one — `pointerup` releases the capture, and the
    // `lostpointercapture` that follows must not seal a second undo step.
    if (!drawing.current) return;

    drawing.current = false;
    lastPosition.current = null;
    onStrokeEnd?.();
  };

  // Focus and hover both feed the cursor, so tabbing in or arrowing across the
  // grid moves the readout the same way the pointer does.
  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;

    onCursorChange?.(null);
  };

  const moveFocus = (position: number) => {
    setFocused(position);
    gridRef.current
      ?.querySelector<HTMLButtonElement>(`[data-position="${position}"]`)
      ?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const arrow = ARROWS[event.key];

    if (!arrow) return;

    // Moving the drawing is the only thing an arrow can usefully mean while the
    // move tool is in hand: the roving ring designates a cell, and this tool
    // has no use for one. No edge guard either — the drawing wraps, so there is
    // no border to stop at.
    if (tool === 'move') {
      event.preventDefault();
      onNudge?.(arrow.column, arrow.row);

      return;
    }

    const row = Math.floor(focused / PIXEL_GRID_SIZE) + arrow.row;
    const column = (focused % PIXEL_GRID_SIZE) + arrow.column;

    if (
      row < 0 ||
      row >= PIXEL_GRID_SIZE ||
      column < 0 ||
      column >= PIXEL_GRID_SIZE
    ) {
      return;
    }

    // Otherwise the arrow scrolls the page under the grid.
    event.preventDefault();
    moveFocus(row * PIXEL_GRID_SIZE + column);
  };

  // Built once per render rather than scanned per cell: a fill can cover the
  // whole artboard, and sixty-four `includes` over it is the same work squared.
  const previewed = new Set(preview);

  return (
    <div
      ref={gridRef}
      role="grid"
      aria-label={label}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      aria-errormessage={errorMessageId}
      aria-disabled={disabled || undefined}
      className={className}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => onCursorChange?.(null)}
      onPointerUp={endStroke}
      onPointerCancel={endStroke}
      onLostPointerCapture={endStroke}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      // A long press must not open the system menu in the middle of a stroke.
      onContextMenu={(event) => event.preventDefault()}
    >
      {ROWS.map((row) => (
        <div key={row} role="row" className="grid grid-cols-8">
          {ROWS.map((column) => {
            const position = row * PIXEL_GRID_SIZE + column;
            const color = colorAt(value, position);
            const index = decodePixel(value[position]);

            return (
              <button
                key={column}
                type="button"
                role="gridcell"
                data-position={position}
                data-preview={previewed.has(position) || undefined}
                disabled={disabled}
                tabIndex={position === focused ? 0 : -1}
                // The colour is named, not numbered: `color 4` tells a screen
                // reader user nothing they can act on, and the name is the one
                // the palette announces for the same swatch. The sentence
                // around it comes from the caller, because sixty-four cells
                // announced half in English is worse than none of them named.
                aria-label={cellLabel({
                  row: row + 1,
                  column: column + 1,
                  color: colorLabels[index] ?? transparentLabel,
                })}
                // A palette colour is a value, not a class — Tailwind has no way
                // to generate the ten of them. A transparent pixel sets none,
                // and the artboard's checkerboard shows through.
                style={color ? { backgroundColor: color } : undefined}
                className={cellClassName}
                onFocus={() => {
                  setFocused(position);
                  onCursorChange?.(position);
                }}
                // The keyboard's way in: Enter and Space fire a click on a real
                // button, and a whole gesture is what one press is — so the
                // keyboard gets the same tools and the same undo steps as the
                // pointer. A mouse click fires this too, after the stroke it
                // already made; the second gesture paints the same pixel the
                // same colour, so it changes nothing and seals nothing.
                onClick={() => {
                  onStrokeStart?.(position);
                  onStrokeEnd?.();
                }}
              />
            );
          })}
        </div>
      ))}
      {/* Last, and out of the grid's flow: absolutely positioned, so it paints
       * over every cell without taking a track. `pointer-events-none` is what
       * keeps the pointer on the grid, which owns the capture and the
       * measuring. Dropped rather than hidden when the rules are off — it
       * carries no state worth keeping mounted. */}
      {rules && <div aria-hidden="true" className={rulesClassName} />}
    </div>
  );
}
