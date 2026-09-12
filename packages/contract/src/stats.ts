import { z } from 'zod';

/**
 * How far back the stats page looks, in days.
 *
 * A closed set rather than any number: the page offers these as presets, and a
 * query the page never asks is one the server has no reason to answer.
 */
export const STATS_RANGES = [7, 30, 90] as const;

export type StatsRange = (typeof STATS_RANGES)[number];

/** A month: long enough to see a week's shape, short enough to read each bar. */
export const DEFAULT_STATS_RANGE = 30 satisfies StatsRange;

export const statsRange = z.literal(STATS_RANGES);

/** What every per-period read takes: the days, the categories, the top list. */
export const statsRangeInput = z.object({
  days: statsRange.default(DEFAULT_STATS_RANGE),
});

export type StatsRangeInput = z.infer<typeof statsRangeInput>;

export const recordVisitInput = z.object({
  /**
   * Whether this browser had already been counted on an earlier day.
   *
   * Said by the browser because only it knows: the server keeps a number per
   * day and nothing that could recognise anyone — which is the point of it.
   */
  returning: z.boolean(),
});

export type RecordVisitInput = z.infer<typeof recordVisitInput>;

/**
 * The day a stat is filed under: `YYYY-MM-DD`, in UTC.
 *
 * Here because both sides have to agree on it. The browser asks to be counted
 * once per such day, and the server files the count under the same one — a
 * browser reading its own local day would be counted twice across a UTC
 * midnight that was not its own.
 */
export function statsDay(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}
