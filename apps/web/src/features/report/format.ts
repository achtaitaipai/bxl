// Built once: `Intl.DateTimeFormat` is expensive to instantiate per render.
const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/**
 * When something was reported, as a moderator's list says it.
 *
 * Absolute and to the minute, where every other date says « 3d » or « 7 Sept »
 * through `#/utils/format-date`. Neither is right here: a moderator reading a
 * queue is deciding whether several reports are one incident or several, and
 * « 3d » on four rows hides exactly the thing that answers it.
 */
export function formatReportDate(reportedAt: string): string {
  return dateFormatter.format(new Date(reportedAt));
}
