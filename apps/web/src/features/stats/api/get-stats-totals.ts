import { useQuery } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';

/** Everything since the beginning — keyed on nothing, so no range refetches it. */
export const statsTotalsQueryOptions = () => trpc.stats.totals.queryOptions();

export function useStatsTotalsQuery() {
  return useQuery(statsTotalsQueryOptions());
}
