import { createFileRoute } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';

import { notificationListQueryOptions } from '#/features/notification/api/get-notifications';
import { NotificationList } from '#/features/notification/components/notification-list';
import { pageTitle } from '#/utils/document-title';

export const Route = createFileRoute('/_authenticated/notifications')({
  // Warmed rather than awaited, like every other list in this app: the component
  // renders its own pending and error states, and blocking the navigation would
  // move both into the router's.
  loader: ({ context: { queryClient } }) => {
    void queryClient.prefetchInfiniteQuery(notificationListQueryOptions());
  },
  head: () => ({ meta: pageTitle(t('notification.title')) }),
  component: Notifications,
});

/**
 * Everything the bell only shows the top of.
 *
 * The same list component the popover renders, over the same query — so a line
 * followed here and a line followed there behave identically, and the page is
 * width and room rather than a second implementation of a row.
 */
function Notifications() {
  const { t } = useTranslations();

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-8">
      <h1 className="mb-6 font-display text-h1">{t('notification.title')}</h1>
      {/* Always enabled, unlike in the popover: this page is nothing else. */}
      <NotificationList enabled />
    </main>
  );
}
