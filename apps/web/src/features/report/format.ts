// Built once: `Intl.DateTimeFormat` is expensive to instantiate per render.
const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/**
 * When something was reported, as a moderator's list says it.
 *
 * Absolute and to the minute, where the bell says « 5 minutes ago » and a byline
 * says « 19 August 2026 ». Neither is right here: a moderator reading a queue is
 * deciding whether several reports are one incident or several, and « 3 days
 * ago » on four rows hides exactly the thing that answers it.
 *
 * Its own copy rather than `features/sprite`'s formatter, and deliberately: one
 * feature never imports another — see `apps/web/README.md`.
 */
export function formatReportDate(reportedAt: string): string {
  return dateFormatter.format(new Date(reportedAt));
}
