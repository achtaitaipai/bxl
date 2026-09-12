import {
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import { cn } from '#lib/tv';

export type BarChartDatum = {
  key: string;
  value: number;
  /**
   * How much of `value` is drawn in the second tone, stacked on top of the
   * rest — the returning visitors of a day's visitors, say. At most `value`.
   */
  share?: number;
  /** What the readout says while this bar is pointed at — its date and value. */
  label: string;
};

export type BarChartProps = Omit<ComponentProps<'figure'>, 'children'> & {
  data: BarChartDatum[];
  /** The whole chart in a sentence, read aloud in place of the bars. */
  label: string;
  /** What the two ends of the baseline stand for, while nothing is pointed at. */
  axis?: [ReactNode, ReactNode];
  /**
   * The names of the two tones, the base first — for data that uses `share`.
   * Two series always get a legend: telling them apart by shade alone is a
   * guess, and a guess nobody should have to make about a number.
   */
  legend?: [ReactNode, ReactNode];
};

/**
 * One series over time, a bar per step — or one series split in two.
 *
 * Square-ended, where most charts round theirs: every other edge in this system
 * is a pixel's, and a soft bar would be the one curve on the page. The split,
 * when there is one, is a lighter step of the same ink rather than a hue: the
 * two parts are one quantity cut in two, not two things to tell apart.
 *
 * The values are read through one line under the bars rather than a tooltip per
 * bar: ninety tooltips is ninety machines for one number at a time, and ninety
 * tab stops for a keyboard that only wants to walk along. The chart is a single
 * stop instead, walked with the arrow keys, and the line says the same thing to
 * a pointer, a keyboard and — being live — a screen reader.
 */
export function BarChart({
  data,
  label,
  axis,
  legend,
  className,
  ...props
}: BarChartProps) {
  const [active, setActive] = useState<number | null>(null);
  // Never below one, so an empty range draws flat bars instead of dividing by
  // zero into bars of no height at all.
  const max = Math.max(1, ...data.map((datum) => datum.value));
  const current = active === null ? undefined : data[active];

  const walk = (event: KeyboardEvent) => {
    const last = data.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? active === null
          ? 0
          : Math.min(last, active + 1)
        : event.key === 'ArrowLeft'
          ? active === null
            ? last
            : Math.max(0, active - 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : undefined;

    if (next === undefined || last < 0) return;
    event.preventDefault();
    setActive(next);
  };

  return (
    <figure className={cn('flex flex-col gap-2', className)} {...props}>
      {legend ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-label text-muted-foreground">
          <LegendKey className="bg-foreground">{legend[0]}</LegendKey>
          <LegendKey className="bg-muted-foreground">{legend[1]}</LegendKey>
        </div>
      ) : null}
      <div
        role="img"
        aria-label={label}
        tabIndex={0}
        onKeyDown={walk}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
        className={cn(
          'flex h-24 items-end border-b border-border outline-none',
          'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
          // The surface between two bars is what tells them apart. A month
          // affords two pixels of it; a quarter on a phone does not.
          data.length > 45 ? 'gap-px' : 'gap-0.5',
        )}
      >
        {data.map((datum, index) => {
          const share = Math.min(datum.share ?? 0, datum.value);

          return (
            // The column is the hit target, not the bar: a quiet day is a bar
            // of no height, and still somewhere to point. It is also what
            // lights up, for the same reason — a zero has no bar to show which
            // one it is.
            <div
              key={datum.key}
              onPointerEnter={() => setActive(index)}
              className={cn(
                'flex h-full min-w-0 flex-1 items-end justify-center',
                active === index && 'bg-muted',
              )}
            >
              <div
                className={cn(
                  'flex w-full max-w-6 flex-col transition-opacity',
                  // The same surface gap between the two parts as between two
                  // bars, and only when both parts are there to separate.
                  share > 0 && share < datum.value && 'gap-0.5',
                  active !== null && active !== index && 'opacity-35',
                )}
                style={{ height: `${(datum.value / max) * 100}%` }}
              >
                {share > 0 ? (
                  <div
                    className="basis-0 bg-muted-foreground"
                    style={{ flexGrow: share }}
                  />
                ) : null}
                <div
                  className="basis-0 bg-foreground"
                  style={{ flexGrow: datum.value - share }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <figcaption
        aria-live="polite"
        className="flex min-h-[1.2em] justify-between gap-2 font-mono text-label text-muted-foreground tabular-nums"
      >
        {current ? (
          <span className="mx-auto text-foreground">{current.label}</span>
        ) : axis ? (
          <>
            <span>{axis[0]}</span>
            <span>{axis[1]}</span>
          </>
        ) : null}
      </figcaption>
    </figure>
  );
}

/** A swatch in the bar's own shape — a square — and the words it stands for. */
function LegendKey({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={cn('size-2.5 shrink-0', className)} />
      {children}
    </span>
  );
}
