import { PIXEL_COLOR_NAMES, PIXEL_PALETTE } from '@repo/ui';

const PIXEL_COUNT = 24;

/**
 * The longest a pixel may wait and the longest it may then take. Their sum is
 * how long a fall lasts, which is what takes it down — see `FestiveFall`.
 */
const MAX_DELAY_MS = 1400;
const MIN_DURATION_MS = 2800;
const MAX_DURATION_MS = 3600;
export const FESTIVE_FALL_MS = MAX_DELAY_MS + MAX_DURATION_MS;

/** Whole multiples of one another, so the pixels look cut from one grid. */
const SIZES = [4, 8, 12] as const;

type ColorName = (typeof PIXEL_COLOR_NAMES)[number];

/*
 * Named rather than indexed, for the reason the header's `NEUTRALS` are. The
 * repeats are weights. Snow is not white alone because the page is nearly as
 * pale: over it, a white pixel has only its shadow to be seen by.
 * Blue stays rare: a touch of it in the air, but a mosaic once piled up.
 */
const COLORS: Record<FestiveSeason, readonly ColorName[]> = {
  snow: ['White', 'White', 'White', 'White', 'Grey', 'Grey', 'Grey', 'Blue'],
  confetti: ['Blue', 'Red', 'Yellow', 'Orange', 'Green', 'Pink'],
};

type FestiveSeason = 'snow' | 'confetti';

export type FestivePixel = {
  color: string;
  size: number;
  /** Where it falls, in percent of the window's width. */
  left: number;
  /** How far it sways to either side, in pixels; the sign is the first side. */
  sway: number;
  delay: number;
  duration: number;
};

/**
 * Snow from December 1st to January 2nd, confetti on the two days around
 * midnight, nothing the rest of the year.
 *
 * On the reader's own clock: the new year is the one that starts where they
 * are. No year is named, so it comes back by itself.
 */
function festiveSeason(date: Date): FestiveSeason | null {
  const month = date.getMonth();
  const day = date.getDate();

  if ((month === 11 && day === 31) || (month === 0 && day === 1)) {
    return 'confetti';
  }

  return month === 11 || (month === 0 && day === 2) ? 'snow' : null;
}

/** The colours that fall today, repeats included, or `null` out of season. */
export function festiveColors(): string[] | null {
  const season = festiveSeason(new Date());
  if (season === null) return null;

  return COLORS[season].map(
    (name) => PIXEL_PALETTE[PIXEL_COLOR_NAMES.indexOf(name)]!,
  );
}

/** One fall, or `null` out of season. */
export function drawFestiveFall(): FestivePixel[] | null {
  const colors = festiveColors();
  if (colors === null) return null;

  return Array.from({ length: PIXEL_COUNT }, (_, index) => ({
    color: pick(colors),
    size: pick(SIZES),
    // One per column, jittered inside it: drawn freely across the width, two
    // dozen pixels clump on one side often enough to look like a mistake.
    left: ((index + Math.random()) / PIXEL_COUNT) * 100,
    sway: between(8, 24) * (Math.random() < 0.5 ? -1 : 1),
    delay: between(0, MAX_DELAY_MS),
    duration: between(MIN_DURATION_MS, MAX_DURATION_MS),
  }));
}

function between(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pick<T>(choices: readonly T[]): T {
  return choices[Math.floor(Math.random() * choices.length)]!;
}
