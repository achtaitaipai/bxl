import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { StatsRange } from '@repo/contract/stats';

import { trpc } from '#/lib/trpc';

export const dailyStatsQueryOptions = (days: StatsRange) =>
  trpc.stats.daily.queryOptions(
    { days },
    {
      // Switching range keeps the charts on screen until the new ones land,
      // rather than blanking four cards to say « loading » over each.
      placeholderData: keepPreviousData,
    },
  );

export function useDailyStatsQuery(days: StatsRange) {
  return useQuery(dailyStatsQueryOptions(days));
}
