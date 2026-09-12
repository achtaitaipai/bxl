// Built once, for the reason `format-date` gives: an `Intl` formatter is
// expensive to instantiate per render, and a card renders ninety labels. `en-GB`
// for the same reason too.
export const numberFormat = new Intl.NumberFormat('en-GB');

export const percentFormat = new Intl.NumberFormat('en-GB', {
  style: 'percent',
  maximumFractionDigits: 1,
});

// UTC because the day each count is filed under is a UTC one — read in the
// browser's zone, « 12 Sept » could be labelled the 11th west of Greenwich.
const dayFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** A `YYYY-MM-DD` stats day, as « 12 Sept ». */
export const dayLabel = (day: string) =>
  dayFormat.format(new Date(`${day}T00:00Z`));
