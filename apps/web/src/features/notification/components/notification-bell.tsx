import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslations } from '@repo/i18n/react';
import {
  BellIcon,
  Popover,
  PopoverContent,
  PopoverPositioner,
  PopoverTrigger,
  Tooltip,
} from '@repo/ui';

import { useUnopenedCountQuery } from '#/features/notification/api/get-unopened-count';
import { useMarkNotificationsOpened } from '#/features/notification/api/mark-opened';
import { NotificationList } from '#/features/notification/components/notification-list';

/** Past this the badge stops counting and starts saying « a lot ». */
const BADGE_MAX = 9;

/**
 * The bell in the header, and the panel behind it.
 *
 * Two states, and they are not the same claim. The badge counts what has not
 * been *opened*, and opening this panel settles all of it at once — the reader
 * has seen that something arrived. What they have *read* is per line, marked by
 * following one, and that is what colours the rows inside. So a panel opened and
 * closed leaves the bell quiet and every line it listed still marked unread,
 * which is the honest reading of what just happened.
 */
export function NotificationBell() {
  const { t } = useTranslations();
  const [open, setOpen] = useState(false);
  const unopened = useUnopenedCountQuery();
  const markOpened = useMarkNotificationsOpened();

  const count = unopened.data?.count ?? 0;
  const label =
    count === 1
      ? t('notification.badgeOne', { count })
      : t('notification.badge', { count });

  return (
    <Popover
      open={open}
      onOpenChange={({ open: next }) => {
        setOpen(next);
        // On the way in, and only when there is something to settle: a reader
        // opening an empty panel writes nothing.
        if (next && count > 0) markOpened.mutate();
      }}
      positioning={{ placement: 'bottom-end', gutter: 8 }}
    >
      {/* The trigger on the outside and the tooltip within, which is the one
          order that works: `Tooltip` renders its child *as* its own trigger and
          hands it every prop it was given, so a `PopoverTrigger` nested inside
          one is cloned — ref included — and the popover loses the element it
          measures itself against. It then opens away from the bell entirely.
          `@repo/ui`'s tooltip says as much on its `children`. */}
      <PopoverTrigger asChild>
        <Tooltip label={t('notification.bell')}>
          <button
            type="button"
            aria-label={count > 0 ? label : t('notification.bell')}
            className="relative flex cursor-pointer items-center px-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <BellIcon filled={count > 0} className="size-5 shrink-0" />
            {count > 0 ? (
              // The number is decoration: the trigger's own name already says
              // it, and a screen reader reading both says it twice.
              <span
                aria-hidden
                className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 font-mono text-[0.625rem] leading-4 text-accent-foreground tabular-nums"
              >
                {count > BADGE_MAX ? `${BADGE_MAX}+` : count}
              </span>
            ) : null}
          </button>
        </Tooltip>
      </PopoverTrigger>

      <PopoverPositioner className="z-40">
        {/* A column with one scroller in the middle, rather than a panel that
            scrolls whole: the way out of it is the last line, and a foot that
            went with the rows would be a link the reader has to scroll a list
            they were not reading to reach. The title stays for the same
            reason. */}
        <PopoverContent className="flex max-h-[70dvh] w-[min(22rem,calc(100vw-2rem))] flex-col border border-foreground bg-surface shadow-[0_8px_24px_rgb(11_13_16/0.08)] outline-none">
          <p className="shrink-0 px-3 pt-3 pb-1 font-mono text-label tracking-[0.12em] text-muted-foreground uppercase">
            {t('notification.title')}
          </p>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <NotificationList enabled={open} onFollow={() => setOpen(false)} />
          </div>

          {/* The panel holds the latest; the page holds all of them. One link
              rather than a second scroller inside a popover the reader has to
              keep open to use. */}
          <div className="shrink-0 border-t border-border px-3 py-2">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-label font-medium underline-offset-4 hover:underline"
            >
              {t('notification.seeAll')}
            </Link>
          </div>
        </PopoverContent>
      </PopoverPositioner>
    </Popover>
  );
}
