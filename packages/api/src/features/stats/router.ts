import {
  recordReferralInput,
  recordVisitInput,
  statsRangeInput,
} from '@repo/contract/stats';

import { moderatorProcedure, publicProcedure, router } from '#lib/trpc';
import {
  categoryStats,
  dailyStats,
  recordReferral,
  recordVisit,
  referrerStats,
  statsTotals,
  topSprites,
} from '#features/stats/service';

/**
 * How the site is doing, and the two writes that feed it.
 *
 * Queries a moderator reads, which `moderation` pointedly has none of — and the
 * reason it gives does not reach this far. There, what a moderator would look
 * at is the site itself, so a console would only repeat it. Here, what is
 * counted is exactly what the site never shows anybody: how many drew, liked,
 * signed up or came by on a given day. So it is its own feature, gated by the
 * same procedure rather than filed under the same name.
 *
 * Five reads rather than one, split by what they are keyed on: the totals do
 * not move with the range, so switching it refetches the four that do and
 * leaves the first alone.
 */
export const statsRouter = router({
  totals: moderatorProcedure.query(() => statsTotals()),

  daily: moderatorProcedure
    .input(statsRangeInput)
    .query(({ input }) => dailyStats(input)),

  categories: moderatorProcedure
    .input(statsRangeInput)
    .query(({ input }) => categoryStats(input)),

  topSprites: moderatorProcedure
    .input(statsRangeInput)
    .query(({ input }) => topSprites(input)),

  referrers: moderatorProcedure
    .input(statsRangeInput)
    .query(({ input }) => referrerStats(input)),

  // Public, and reading nothing about who asks: a visitor who never signs in is
  // the visitor this counts most. It opens no session and writes no row that
  // names anyone — see `dailyVisit` — and it sits behind the same rate limit as
  // every other call, which is as much as a number this indicative is worth.
  recordVisit: publicProcedure
    .input(recordVisitInput)
    .mutation(({ input }) => recordVisit(input)),

  // Public for the reason `recordVisit` is, and as anonymous: a host, a day and
  // nothing about who followed the link.
  recordReferral: publicProcedure
    .input(recordReferralInput)
    .mutation(({ input }) => recordReferral(input)),
});
