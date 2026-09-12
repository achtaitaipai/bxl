import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { StatsRange } from '@repo/contract/stats';

import { trpc } from '#/lib/trpc';

export const topSpritesQueryOptions = (days: StatsRange) =>
  trpc.stats.topSprites.queryOptions(
    { days },
    // For the reason `get-daily-stats` gives: the old range holds the frame.
    { placeholderData: keepPreviousData },
  );

export function useTopSpritesQuery(days: StatsRange) {
  return useQuery(topSpritesQueryOptions(days));
}
