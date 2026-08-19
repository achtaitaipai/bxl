import { Button, ErrorText } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useNotificationListQuery } from '#/features/notification/api/get-notifications';
import { useMarkNotificationRead } from '#/features/notification/api/mark-read';
import { NotificationItem } from '#/features/notification/components/notification-item';
import { apiErrorMessage } from '#/utils/api-error';

type NotificationListProps = {
  /**
   * Whether the list is being looked at. The panel is on every page and most of
   * them are never opened, so the request leaves on the first opening rather
   * than on every render of the header.
   */
  enabled: boolean;
  /** Called once a line has been followed — the popover closes on it. */
  onFollow?: () => void;
};

/** The rows themselves, shared by the popover and the page. */
export function NotificationList({ enabled, onFollow }: NotificationListProps) {
  const { t } = useTranslations();
  const notifications = useNotificationListQuery(enabled);
  const markRead = useMarkNotificationRead();
  const items = notifications.data?.pages.flatMap((page) => page.items) ?? [];

  const follow = (id: number) => {
    // Fired beside the navigation rather than awaited before it: the reader is
    // already on their way, and a line that fails to be marked read is worth
    // none of their waiting.
    markRead.mutate({ id });
    onFollow?.();
  };

  if (notifications.isPending) {
    return (
      <p className="px-3 py-4 text-sm text-muted-foreground">
        {t('common.loading')}
      </p>
    );
  }

  // Only when nothing is on screen does the error get to be the whole answer,
  // as in `LikersDialog`: an infinite query keeps the pages it holds when a
  // *next* one fails, and replacing the lines already listed with one line of
  // error would take the answer away to report what the foot below reports.
  if (items.length === 0) {
    return notifications.isError ? (
      <ErrorText className="px-3 py-4">
        {t('notification.error', {
          message: apiErrorMessage(t, notifications.error),
        })}
      </ErrorText>
    ) : (
      <p className="px-3 py-4 text-sm text-muted-foreground">
        {t('notification.empty')}
      </p>
    );
  }

  return (
    <>
      <ul className="flex flex-col">
        {items.map((notification) => (
          <NotificationItem
            key={notification.id}
            notification={notification}
            onFollow={follow}
          />
        ))}
      </ul>

      {notifications.hasNextPage ? (
        <div className="px-3 py-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={notifications.isFetchingNextPage}
            onClick={() => void notifications.fetchNextPage()}
          >
            {notifications.isFetchingNextPage
              ? t('common.pending')
              : t('common.showMore')}
          </Button>
        </div>
      ) : null}

      {/* Only a failure of the *next* page: the first one's is the body above,
          and showing both would say it twice. */}
      {notifications.data && notifications.error ? (
        <ErrorText className="px-3 pb-2">
          {t('notification.error', {
            message: apiErrorMessage(t, notifications.error),
          })}
        </ErrorText>
      ) : null}
    </>
  );
}
