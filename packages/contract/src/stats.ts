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

/** The longest name DNS allows, which is the longest host worth counting. */
export const REFERRER_HOST_MAX = 253;

/**
 * What a host may be spelled with once `referrerHost` is done with it. The
 * underscore is for Android package names, which some apps send as theirs.
 */
const REFERRER_HOST = /^[a-z0-9_.-]+$/;

/**
 * The scheme and authority of an address, up to the host. Read with a pattern
 * rather than `URL`, which this package has no type for — see its tsconfig —
 * and none is needed: a referrer comes serialized by the browser, not typed by
 * a person. `android-app:` is what an Android app sends when it opens a link
 * in the browser — the Reddit app as `android-app://com.reddit.frontpage` — and
 * says more than no referrer at all.
 */
const REFERRER_ORIGIN = /^(?:https?|android-app):\/\/(?:[^@/?#]*@)?([^/?#:]+)/i;

/**
 * The site an address belongs to, as the stats file it: the host, lowercase,
 * without a leading `www.` — `www.reddit.com` and `reddit.com` are one site to
 * whoever reads the list. Null for anything that is not an arrival from a site:
 * an empty referrer, a `javascript:` or `file:` one, a host this would refuse.
 *
 * Here because both sides spell it: the browser to reduce `document.referrer`
 * to what it sends, the server's input to accept only what this could return.
 */
export function referrerHost(address: string): string | null {
  const host = REFERRER_ORIGIN.exec(address)?.[1]
    ?.toLowerCase()
    .replace(/^www\./, '');
  if (!host || host.length > REFERRER_HOST_MAX || !REFERRER_HOST.test(host)) {
    return null;
  }

  return host;
}

export const recordReferralInput = z.object({
  /**
   * The host `referrerHost` made of `document.referrer`. Checked for its shape
   * again here: anybody can call this, and whatever it holds ends up on a
   * moderator's screen.
   */
  host: z.string().max(REFERRER_HOST_MAX).regex(REFERRER_HOST),
});

export type RecordReferralInput = z.infer<typeof recordReferralInput>;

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
