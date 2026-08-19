import { useInfiniteQuery } from '@tanstack/react-query';
import { NOTIFICATION_PAGE_SIZE } from '@repo/contract/notification';

import { trpc } from '#/lib/trpc';
import { getNextPageParam } from '#/utils/pagination';

/** The reader's own notifications, newest first. */
export const notificationListQueryOptions = () =>
  trpc.notification.list.infiniteQueryOptions(
    { limit: NOTIFICATION_PAGE_SIZE },
    { getNextPageParam },
  );

/**
 * `enabled` for the reason the likers dialog gives: the bell is on every page
 * and most of them are never opened, so the list is asked for at the first
 * opening rather than on every render of the header. The count beside it is a
 * separate, much cheaper query — see `get-unopened-count`.
 */
export function useNotificationListQuery(enabled: boolean) {
  return useInfiniteQuery({ ...notificationListQueryOptions(), enabled });
}
