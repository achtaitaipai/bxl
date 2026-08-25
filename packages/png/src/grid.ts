import { PixelBuffer, type Rgb } from '#encode';

/*
 * A grid of flat square cells, and the shadow it casts.
 *
 * Deliberately knows nothing about sprites: it is handed a size, a number of
 * cells, and a function that says what colour each one is. What that function
 * reads — sixty-four characters, a palette, a row from somewhere else — is the
 * caller's business, and keeping it out of here is what lets the server's
 * per-sprite card and the site's own card share the drawing without sharing a
 * dependency on each other.
 */

export type Shadow = {
  color: Rgb;
  /** How dark it gets. Nothing here stacks, so this is the whole of it. */
  alpha: number;
  /** How far down and to the right, in device pixels. */
  offset: number;
};

export type Grid = {
  /** Top-left of the grid on the canvas. */
  x: number;
  y: number;
  /** The side of one cell, in device pixels. */
  cell: number;
  columns: number;
  rows: number;
  /** The colour of one cell, or `null` for one that paints nothing. */
  colorAt: (column: number, row: number) => Rgb | null;
  shadow?: Shadow;
};

/** Which cell a canvas coordinate falls in, or `null` outside the grid. */
function cellAt(grid: Grid, x: number, y: number): Rgb | null {
  const column = Math.floor((x - grid.x) / grid.cell);
  const row = Math.floor((y - grid.y) / grid.cell);

  if (column < 0 || column >= grid.columns) return null;
  if (row < 0 || row >= grid.rows) return null;

  return grid.colorAt(column, row);
}

/**
 * The grid, its shadow underneath.
 *
 * The shadow is the silhouette offset rather than the silhouette blurred, and
 * that is a choice about the medium: this is pixel art, where a hard offset
 * shadow is the convention and a gaussian is the thing that makes eight-pixel
 * artwork look like a photograph of itself. It is also what makes the drawing
 * legible at all — the app's ground is level with the palette's own white, so a
 * white sprite on it is read entirely by the shadow around it, exactly as the
 * feed's `drop-shadow` filter does in the browser.
 *
 * Painted where the offset silhouette falls and the silhouette itself does not,
 * so overlapping cells cannot darken each other twice.
 */
export function drawGrid(canvas: PixelBuffer, grid: Grid): void {
  const { shadow } = grid;

  if (shadow) {
    const width = grid.columns * grid.cell;
    const height = grid.rows * grid.cell;

    for (let y = grid.y; y < grid.y + height + shadow.offset; y += 1) {
      for (let x = grid.x; x < grid.x + width + shadow.offset; x += 1) {
        // Under the drawing there is nothing to see, so it is not painted:
        // opaque cells cover it, and transparent ones are meant to show the
        // ground rather than the shadow of the cell beside them.
        if (cellAt(grid, x, y)) continue;
        if (!cellAt(grid, x - shadow.offset, y - shadow.offset)) continue;

        canvas.blend(x, y, shadow.color, shadow.alpha);
      }
    }
  }

  for (let row = 0; row < grid.rows; row += 1) {
    for (let column = 0; column < grid.columns; column += 1) {
      const color = grid.colorAt(column, row);
      if (!color) continue;

      canvas.fill(
        grid.x + column * grid.cell,
        grid.y + row * grid.cell,
        grid.cell,
        grid.cell,
        color,
      );
    }
  }
}
