import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { StatsRange } from '@repo/contract/stats';

import { trpc } from '#/lib/trpc';

export const categoryStatsQueryOptions = (days: StatsRange) =>
  trpc.stats.categories.queryOptions(
    { days },
    // For the reason `get-daily-stats` gives: the old range holds the frame.
    { placeholderData: keepPreviousData },
  );

export function useCategoryStatsQuery(days: StatsRange) {
  return useQuery(categoryStatsQueryOptions(days));
}
