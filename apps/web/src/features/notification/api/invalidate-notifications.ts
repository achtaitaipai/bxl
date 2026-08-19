import { useQueryClient } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';

/**
 * One key for the whole feature: the panel's pages and the count on the bell go
 * stale together.
 *
 * They have to. The badge is a `count(*)` over the very rows the list renders,
 * so invalidating one and not the other is how a panel comes to show three
 * unread lines under a bell that says none.
 */
export function useInvalidateNotifications() {
  const queryClient = useQueryClient();

  return () =>
    queryClient.invalidateQueries({ queryKey: trpc.notification.pathKey() });
}
