import { useMutation } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';
import { useInvalidateNotifications } from '#/features/notification/api/invalidate-notifications';

/**
 * « I have seen that these arrived », which is what opening the panel says and
 * all it says.
 *
 * One mutation for the whole set rather than one per line, because that is the
 * shape of the claim: the reader looked at the bell, not at any particular
 * notification. What they actually read is `mark-read`, a separate state on a
 * separate column, and this write deliberately leaves it alone — the lines they
 * did not click keep showing as unread inside a panel whose badge is now zero.
 */
export function useMarkNotificationsOpened() {
  const invalidate = useInvalidateNotifications();

  return useMutation(
    trpc.notification.markOpened.mutationOptions({
      onSuccess: () => invalidate(),
    }),
  );
}
