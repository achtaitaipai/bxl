import { useMutation } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';
import { useInvalidateNotifications } from '#/features/notification/api/invalidate-notifications';

/**
 * One line, clicked.
 *
 * Fired beside the navigation rather than awaited before it: the reader is
 * already on their way to the sprite, and a line that fails to be marked read is
 * worth none of their waiting. The invalidation catches up whenever the answer
 * does.
 */
export function useMarkNotificationRead() {
  const invalidate = useInvalidateNotifications();

  return useMutation(
    trpc.notification.markRead.mutationOptions({
      onSuccess: () => invalidate(),
    }),
  );
}
