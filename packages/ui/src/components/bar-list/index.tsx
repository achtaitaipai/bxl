import type { ComponentProps, ReactNode } from 'react';

import { cn } from '#lib/tv';

export type BarListDatum = {
  key: string;
  label: ReactNode;
  value: number;
  /** The value as the reader should see it — formatted, say. `value` if absent. */
  display?: ReactNode;
};

export type BarListProps = Omit<ComponentProps<'ul'>, 'children'> & {
  data: BarListDatum[];
};

/**
 * A handful of named quantities, a horizontal bar each — a breakdown rather
 * than a series, so it is read row by row instead of left to right.
 *
 * A list of words and numbers first, with the bars as the picture of them: a
 * screen reader reads « Animals & nature, 12 » and loses nothing, which is why
 * the bars are hidden from it. The rows share one grid, so every bar starts at
 * the same x whatever the length of the label before it; the longest bar is
 * the longest value, and the rest are drawn against it.
 */
export function BarList({ data, className, ...props }: BarListProps) {
  // Never below one, for the reason `BarChart` gives.
  const max = Math.max(1, ...data.map((datum) => datum.value));

  return (
    <ul
      className={cn(
        'grid grid-cols-[minmax(0,max-content)_1fr_auto] items-center gap-x-3 gap-y-2',
        className,
      )}
      {...props}
    >
      {data.map((datum) => (
        <li
          key={datum.key}
          className="col-span-3 grid grid-cols-subgrid items-center"
        >
          <span className="truncate text-label">{datum.label}</span>
          <span aria-hidden className="block h-3">
            <span
              className="block h-full bg-foreground"
              style={{ width: `${(datum.value / max) * 100}%` }}
            />
          </span>
          <span className="text-right font-mono text-label text-muted-foreground tabular-nums">
            {datum.display ?? datum.value}
          </span>
        </li>
      ))}
    </ul>
  );
}
