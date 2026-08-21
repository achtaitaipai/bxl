import { Link } from '@tanstack/react-router';
import type { NotificationListItem } from '@repo/api';
import { NOTIFICATION_FORK } from '@repo/contract/notification';
import { useTranslations } from '@repo/i18n/react';
import { SpriteView } from '@repo/ui';

import { formatNotificationDate } from '#/features/notification/format';

type NotificationItemProps = {
  notification: NotificationListItem;
  /** Marks the line read, and dismisses whatever it was rendered inside. */
  onFollow: (id: number) => void;
};

/**
 * One line of the panel: what happened, to which drawing, and how long ago.
 *
 * The drawing on the left is the one the line leads to — the fork for a fork,
 * the liked sprite for a like — so the picture and the destination are the same
 * thing rather than an illustration beside a link.
 */
export function NotificationItem({
  notification,
  onFollow,
}: NotificationItemProps) {
  const { t } = useTranslations();
  const fork = notification.type === NOTIFICATION_FORK;

  // A fork is worth opening at the drawing it became; a like, at the drawing
  // that was liked. Both are published by the time they are announced, so the
  // slug always leads somewhere.
  const slug = fork
    ? (notification.forkSlug ?? notification.spriteSlug)
    : notification.spriteSlug;
  const pixels = fork
    ? (notification.forkPixels ?? notification.spritePixels)
    : notification.spritePixels;

  const sentence = fork
    ? t('notification.fork', {
        actor: notification.actorName,
        fork: notification.forkTitle ?? '',
        sprite: notification.spriteTitle,
      })
    : t('notification.like', {
        actor: notification.actorName,
        sprite: notification.spriteTitle,
      });

  return (
    <li>
      <Link
        to="/s/$slug"
        params={{ slug }}
        onClick={() => onFollow(notification.id)}
        // `read_at` is what colours the line, never `opened_at`: glancing at the
        // bell is not reading, so a panel opened and closed leaves every line it
        // listed looking exactly as unread as it was.
        className={`flex items-start gap-3 px-3 py-3 outline-none hover:bg-muted focus-visible:bg-muted ${
          notification.readAt ? '' : 'bg-accent/8'
        }`}
      >
        <SpriteView
          value={pixels}
          // Decoration: the sentence beside it already names the drawing, and a
          // screen reader repeating the title would read every line twice.
          label=""
          className="size-10 shrink-0"
        />

        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm">{sentence}</span>
          <span className="font-mono text-label tracking-[0.12em] text-muted-foreground uppercase">
            {formatNotificationDate(notification.createdAt)}
          </span>
        </span>

        {notification.readAt ? null : (
          <>
            {/* The word, then the dot. An `aria-label` on the dot alone would
                be read by nobody — a span carries no role, and a name on a
                role-less element is not exposed — so the state is said the way
                `SpriteTile` says « draft »: out of sight, in the flow of the
                line it belongs to. `sr-only` is out of flow, so it is not a
                flex item and takes none of the gap. */}
            <span className="sr-only">{t('notification.unread')}</span>
            <span
              aria-hidden
              className="mt-1.5 size-2 shrink-0 rounded-full bg-accent"
            />
          </>
        )}
      </Link>
    </li>
  );
}
