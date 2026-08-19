// Built once: `Intl.RelativeTimeFormat` is expensive to instantiate per render,
// and the panel renders twenty lines at a time.
const relativeFormatter = new Intl.RelativeTimeFormat('en-GB', {
  numeric: 'auto',
});

/** Largest unit first: the loop below stops at the first one the gap fills. */
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 60 * 60 * 1000],
  ['month', 30 * 24 * 60 * 60 * 1000],
  ['week', 7 * 24 * 60 * 60 * 1000],
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
];

/**
 * When a notification arrived, as the panel says it — « 5 minutes ago ».
 *
 * Relative rather than the long date a byline wears, because these are read as
 * a stream: what matters about a like is whether it is news, and « 19 August
 * 2026 » makes the reader do that subtraction themselves. A sprite's own page
 * still dates it properly.
 *
 * Its own copy rather than `features/sprite`'s formatter, and deliberately: one
 * feature never imports another (see `apps/web/README.md`), and these two want
 * different things from the same instant anyway.
 */
export function formatNotificationDate(createdAt: string): string {
  const elapsed = Date.now() - new Date(createdAt).getTime();

  for (const [unit, ms] of STEPS) {
    if (elapsed >= ms) {
      return relativeFormatter.format(-Math.floor(elapsed / ms), unit);
    }
  }

  // Under a minute, and `numeric: 'auto'` turns this one into « now » rather
  // than « in 0 seconds ».
  return relativeFormatter.format(0, 'second');
}
