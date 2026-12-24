/** The side of a pixel, and of the grid everything here moves on. */
const CELL = 8;

/** Fifteen notches a second: slow enough to be seen as notches. */
const STEP_MS = 1000 / 15;

/** How much of the window the heap may take at its tallest. */
const MAX_HEAP = 0.15;

/**
 * Pixels per second for each column of the grid, so that a phone and a wide
 * screen fill up at the same pace. It opens on a few and thickens.
 */
const FIRST_RATE = 1 / 30;
const FULL_RATE = 1 / 9;
const THICKEN_MS = 30_000;

/** One pixel in four passes behind the page instead of in front of it. */
const BEHIND = 0.25;

/** One notch in ten also goes sideways. */
const SWAY = 0.1;

const COLLAPSE_MS = 500;

type Flake = {
  column: number;
  /** Cells up from the bottom of the window. */
  level: number;
  color: string;
  /** Moves every other step. One speed for all reads as a sheet. */
  isSlow: boolean;
  isBehind: boolean;
};

export type Snowfall = {
  /** Drops everything off the bottom, then calls `onCleared`. */
  collapse: () => void;
  /** Stops where it is, for a canvas that is going away. */
  stop: () => void;
};

/**
 * Pixels that fall and pile up along the bottom of the window, on two canvases
 * laid one over the page and one under it. The heap is all on the front one:
 * whichever side a pixel came down, it lands in the same snow.
 *
 * Falling sand rather than physics: a pixel goes down one cell, slides into a
 * neighbouring dip if there is one, and otherwise stays. Nothing can come to
 * rest over a hole, so the heap is one stack of colours per column and needs no
 * grid of its own.
 *
 * On a canvas because the heap runs to a couple of thousand pixels, which is
 * more elements than an ornament may add to the page.
 *
 * The size is read once: `useIdle` counts a resize as activity, so a fall never
 * outlives the window it was measured in.
 */
export function startSnowfall(
  front: HTMLCanvasElement,
  back: HTMLCanvasElement,
  colors: readonly string[],
  onCleared: () => void,
): Snowfall {
  const width = front.clientWidth;
  const height = front.clientHeight;
  const frontContext = prepare(front, width, height);
  const backContext = prepare(back, width, height);

  const columns = Math.ceil(width / CELL);
  const top = Math.ceil(height / CELL);
  const heap: string[][] = Array.from({ length: columns }, () => []);
  const limits = drawDunes(columns, top * MAX_HEAP);
  // Columns let go one after the other, or the heap leaves as a single block.
  const lags = heap.map(() => Math.random() * 0.3);
  let flakes: Flake[] = [];

  const startedAt = performance.now();
  let steppedAt = startedAt;
  let steps = 0;
  let due = 0;
  let collapsedAt: number | null = null;
  let frame = requestAnimationFrame(tick);

  function tick(now: number) {
    if (collapsedAt !== null) {
      const progress = Math.min(
        Math.max(now - collapsedAt, 0) / COLLAPSE_MS,
        1,
      );
      if (progress === 1) {
        onCleared();
        return;
      }
      paint(progress);
    } else if (now - steppedAt >= STEP_MS) {
      // One step however late the frame is: a stalled page picks up where it
      // was instead of racing to catch up.
      steppedAt = now;
      step(now - startedAt);
      paint(0);
    }

    frame = requestAnimationFrame(tick);
  }

  function step(elapsed: number) {
    steps += 1;
    const thickness = Math.min(elapsed / THICKEN_MS, 1);
    const rate = FIRST_RATE + (FULL_RATE - FIRST_RATE) * thickness;
    due += (columns * rate * STEP_MS) / 1000;
    for (; due >= 1; due -= 1) {
      const isBehind = Math.random() < BEHIND;
      flakes.push({
        column: Math.floor(Math.random() * columns),
        level: top,
        color: colors[Math.floor(Math.random() * colors.length)]!,
        // What is further away seems to fall slower.
        isSlow: isBehind || Math.random() < 0.2,
        isBehind,
      });
    }

    flakes = flakes.filter(
      (flake) => (flake.isSlow && steps % 2 === 0) || fall(flake),
    );
  }

  /** Moves a flake by one cell. False once it has come to rest. */
  function fall(flake: Flake): boolean {
    const side = Math.random() < 0.5 ? -1 : 1;

    if (Math.random() < SWAY && heightAt(flake.column + side) <= flake.level) {
      flake.column += side;
    }

    const stack = heap[flake.column]!;
    // Another flake may have settled in this very cell since the last step.
    flake.level = Math.max(flake.level, stack.length);
    if (flake.level > stack.length) {
      flake.level -= 1;
      return true;
    }

    // Two cells down rather than one: at one, every bump is levelled and the
    // heap rises as a flat bar.
    const dip = [side, -side].find(
      (offset) => heightAt(flake.column + offset) <= flake.level - 2,
    );
    if (dip !== undefined) {
      flake.column += dip;
      flake.level -= 1;
      return true;
    }

    // Past the limit it melts into the heap, which is how the snow goes on
    // without ever burying the page.
    if (stack.length < limits[flake.column]!) stack.push(flake.color);
    return false;
  }

  /** Outside the window counts as a wall. */
  function heightAt(column: number): number {
    return heap[column]?.length ?? Infinity;
  }

  /** `progress` is how far into the collapse, from 0 to 1. */
  function paint(progress: number) {
    frontContext?.clearRect(0, 0, width, height);
    backContext?.clearRect(0, 0, width, height);

    const heapDrop = top * MAX_HEAP + 2;
    heap.forEach((stack, column) => {
      const lag = lags[column]!;
      const own = Math.max(progress - lag, 0) / (1 - lag);
      const drop = Math.round(own * own * heapDrop);
      stack.forEach((color, level) =>
        paintCell(frontContext, column, level - drop, color),
      );
    });

    const airDrop = Math.round(progress * progress * (top + 1));
    for (const flake of flakes) {
      const context = flake.isBehind ? backContext : frontContext;
      paintCell(context, flake.column, flake.level - airDrop, flake.color);
    }
  }

  function paintCell(
    context: CanvasRenderingContext2D | null,
    column: number,
    level: number,
    color: string,
  ) {
    if (!context || level < 0) return;
    context.fillStyle = color;
    context.fillRect(column * CELL, height - (level + 1) * CELL, CELL, CELL);
  }

  return {
    collapse: () => {
      collapsedAt ??= performance.now();
    },
    stop: () => cancelAnimationFrame(frame),
  };
}

/** Sizes a canvas for the screen's density, and draws in CSS pixels after. */
function prepare(canvas: HTMLCanvasElement, width: number, height: number) {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext('2d');
  context?.scale(ratio, ratio);
  return context;
}

/**
 * How high each column may rise: long, uneven waves under the limit, so a full
 * heap is a drift of snow rather than a ruled line.
 */
function drawDunes(columns: number, max: number): number[] {
  const first = Math.random() * Math.PI * 2;
  const second = Math.random() * Math.PI * 2;

  return Array.from({ length: columns }, (_, column) => {
    const wave =
      Math.sin(column / 13 + first) * 0.6 + Math.sin(column / 5 + second) * 0.4;
    return Math.round(max * (0.75 + 0.25 * wave));
  });
}
