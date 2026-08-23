import { Link } from '@tanstack/react-router';
import type { NotificationListItem } from '@repo/api';
import {
  NOTIFICATION_FORK,
  NOTIFICATION_REPORT,
} from '@repo/contract/notification';
import { useTranslations } from '@repo/i18n/react';
import { FlagIcon, SpriteView } from '@repo/ui';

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
 *
 * A report is the one line that is not about the reader's own work, and it looks
 * different for it: a flag rather than a drawing, because what it leads to may
 * be an account, and because a moderator scanning the panel should be able to
 * tell « something needs you » from « somebody liked your rocket » without
 * reading either.
 */
export function NotificationItem({
  notification,
  onFollow,
}: NotificationItemProps) {
  const { t } = useTranslations();

  if (notification.type === NOTIFICATION_REPORT) {
    return <ReportLine notification={notification} onFollow={onFollow} />;
  }

  const fork = notification.type === NOTIFICATION_FORK;

  // A fork is worth opening at the drawing it became; a like, at the drawing
  // that was liked. Both are published by the time they are announced, so the
  // slug always leads somewhere.
  //
  // The `??` on the sprite's own columns is the type being honest rather than a
  // case that happens: they went nullable when reports arrived, and a like or a
  // fork always has them. A line that somehow had neither would be a sentence
  // with a hole in it, and `spriteStillThere` in `@repo/api` drops it before it
  // ever reaches here.
  const slug = fork
    ? (notification.forkSlug ?? notification.spriteSlug)
    : notification.spriteSlug;
  const pixels = fork
    ? (notification.forkPixels ?? notification.spritePixels)
    : notification.spritePixels;

  if (!slug || !pixels) return null;

  const sentence = fork
    ? t('notification.fork', {
        actor: notification.actorName,
        fork: notification.forkTitle ?? '',
        sprite: notification.spriteTitle ?? '',
      })
    : t('notification.like', {
        actor: notification.actorName,
        sprite: notification.spriteTitle ?? '',
      });

  return (
    <Line
      notification={notification}
      onFollow={onFollow}
      to="/s/$slug"
      params={{ slug }}
      picture={
        <SpriteView
          value={pixels}
          // Decoration: the sentence beside it already names the drawing, and a
          // screen reader repeating the title would read every line twice.
          label=""
          className="size-10 shrink-0"
        />
      }
      sentence={sentence}
    />
  );
}

/**
 * « Somebody reported something », for a moderator.
 *
 * Where the click leads is whichever of the two columns the report filled — the
 * drawing, or the account — and the page it opens is the ordinary one, with the
 * count and the reasons on it. The reported *text* is deliberately not here: a
 * bell is shown without being asked for, and what a stranger wrote about
 * somebody does not belong in one.
 */
function ReportLine({ notification, onFollow }: NotificationItemProps) {
  const { t } = useTranslations();

  const picture = (
    <span className="flex size-10 shrink-0 items-center justify-center border border-destructive text-destructive">
      <FlagIcon className="size-5" />
    </span>
  );

  if (notification.reportSpriteSlug) {
    return (
      <Line
        notification={notification}
        onFollow={onFollow}
        to="/s/$slug"
        params={{ slug: notification.reportSpriteSlug }}
        picture={picture}
        sentence={t('notification.report', {
          actor: notification.actorName,
          target: notification.reportSpriteTitle ?? '',
        })}
      />
    );
  }

  if (notification.reportedHandle) {
    return (
      <Line
        notification={notification}
        onFollow={onFollow}
        to="/u/$handle"
        params={{ handle: notification.reportedHandle }}
        picture={picture}
        sentence={t('notification.report', {
          actor: notification.actorName,
          // The address rather than the display name: it is what the link goes
          // to, and it is the one an account cannot change under a moderator
          // mid-queue without the link changing with it.
          target: `@${notification.reportedHandle}`,
        })}
      />
    );
  }

  // Neither column filled — a shape the CHECK in `@repo/db` does not permit and
  // the joins do not produce. Rendering nothing is the only honest answer.
  return null;
}

/**
 * The row itself, shared by all three kinds: a picture, a sentence, a date, and
 * the dot that says it has not been read.
 *
 * Extracted when reports arrived and the destination stopped being « always a
 * sprite » — everything but `to`, `params` and the picture is identical, and
 * three copies of the unread dot is three places to get it wrong.
 */
function Line({
  notification,
  onFollow,
  to,
  params,
  picture,
  sentence,
}: NotificationItemProps & {
  to: '/s/$slug' | '/u/$handle';
  params: { slug: string } | { handle: string };
  picture: React.ReactNode;
  sentence: string;
}) {
  const { t } = useTranslations();

  return (
    <li>
      <Link
        to={to}
        params={params}
        search={{}}
        onClick={() => onFollow(notification.id)}
        // `read_at` is what colours the line, never `opened_at`: glancing at the
        // bell is not reading, so a panel opened and closed leaves every line it
        // listed looking exactly as unread as it was.
        className={`flex items-start gap-3 px-3 py-3 outline-none hover:bg-muted focus-visible:bg-muted ${
          notification.readAt ? '' : 'bg-accent/8'
        }`}
      >
        {picture}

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
