import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { StatsRange } from '@repo/contract/stats';

import { trpc } from '#/lib/trpc';

export const referrerStatsQueryOptions = (days: StatsRange) =>
  trpc.stats.referrers.queryOptions(
    { days },
    // For the reason `get-daily-stats` gives: the old range holds the frame.
    { placeholderData: keepPreviousData },
  );

export function useReferrerStatsQuery(days: StatsRange) {
  return useQuery(referrerStatsQueryOptions(days));
}
