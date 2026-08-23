import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { REPORT_PAGE_SIZE } from '@repo/contract/report';

import { getNextPageParam } from '#/utils/pagination';
import { trpc } from '#/lib/trpc';

/**
 * How many people reported a thing — a moderator's number, and nobody else's.
 *
 * Its own query rather than a field on `sprite.bySlug`, which is what keeps the
 * page a reader loads free of any column about reports at all. `enabled` is the
 * caller's moderator flag: the request only leaves for someone whose session
 * says they may ask, and the server re-reads the role from the table before
 * answering.
 */
export function useSpriteReportCountQuery(id: string, enabled: boolean) {
  return useQuery({
    ...trpc.report.countForSprite.queryOptions({ id }),
    enabled,
  });
}

export function useUserReportCountQuery(handle: string, enabled: boolean) {
  return useQuery({
    ...trpc.report.countForUser.queryOptions({ handle }),
    enabled,
  });
}

/**
 * And what was actually said, newest first.
 *
 * `enabled` on the dialog being open, for the reason `useSpriteLikersQuery`
 * gives: the number is on the page for every sprite a moderator opens, and most
 * of them are never clicked.
 */
export function useSpriteReportsQuery(id: string, enabled: boolean) {
  return useInfiniteQuery({
    ...trpc.report.listForSprite.infiniteQueryOptions(
      { id, limit: REPORT_PAGE_SIZE },
      { getNextPageParam },
    ),
    enabled,
  });
}

export function useUserReportsQuery(handle: string, enabled: boolean) {
  return useInfiniteQuery({
    ...trpc.report.listForUser.infiniteQueryOptions(
      { handle, limit: REPORT_PAGE_SIZE },
      { getNextPageParam },
    ),
    enabled,
  });
}
