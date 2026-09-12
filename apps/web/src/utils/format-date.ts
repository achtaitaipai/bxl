const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

/**
 * Past this, a count stops being news and becomes arithmetic — « 11w » makes
 * the reader do the subtraction a date would have spared them. It also keeps
 * the month out of the steps, and with it the narrow « m » it shares with the
 * minute.
 */
const RELATIVE_UNTIL = 4 * WEEK;

// Built once: an `Intl` formatter is expensive to instantiate per render, and
// the feed and the panel render twenty dates at a time. `en-GB` rather than
// `getLocale()`, which answers `en` and would print « Sep 7 ».
const unit = (name: string) =>
  new Intl.NumberFormat('en-GB', {
    style: 'unit',
    unit: name,
    unitDisplay: 'narrow',
  });

/** Largest unit first: the loop below stops at the first one the gap fills. */
const STEPS: [Intl.NumberFormat, number][] = [
  [unit('week'), WEEK],
  [unit('day'), DAY],
  [unit('hour'), HOUR],
  [unit('minute'), MINUTE],
];
const seconds = unit('second');

const shortDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
});
const shortDateWithYear = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/**
 * When something happened, as every date in the app but a moderator's says it:
 * how long ago while that is still news — « 3s », « 2d », « 1w » — and a short
 * date after — « 7 Sept », with the year only once it is not this one.
 *
 * The value arrives as an ISO string — see the sprite service on why it is not
 * a `Date`.
 */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  // A browser clock a little ahead of the server's would otherwise date a
  // fresh like in the future.
  const elapsed = Math.max(0, now.getTime() - date.getTime());

  if (elapsed >= RELATIVE_UNTIL) {
    return date.getFullYear() === now.getFullYear()
      ? shortDate.format(date)
      : shortDateWithYear.format(date);
  }

  for (const [formatter, ms] of STEPS) {
    if (elapsed >= ms) return formatter.format(Math.floor(elapsed / ms));
  }

  return seconds.format(Math.floor(elapsed / SECOND));
}
