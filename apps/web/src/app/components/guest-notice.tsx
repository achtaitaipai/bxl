import { useRef } from 'react';
import { Link, useMatchRoute } from '@tanstack/react-router';
import { Button, CloseIcon } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useGuestNoticeSilence } from '#/app/guest-notice';
import { useSession } from '#/features/auth/api/session';

/**
 * What nothing else on the site tells a guest: this browser is their account.
 *
 * A guest is opened by a gesture rather than by a screen — see
 * `useEnsureSession` — so nobody ever chose to be one, and the only invitation
 * to open a real account is an item inside the profile menu. This is the site
 * saying it out loud, with the way out beside it — once, and then at most
 * once a day, which is what closing it buys.
 *
 * In the shell because it reads the session, which `features/auth` answers and
 * only `app/` is allowed to ask. It is not a toast: a toast acknowledges a
 * gesture and goes, and this is a standing fact about the session that waits to
 * be read.
 *
 * Floating rather than in the flow, and that is not a taste: `--app-header`,
 * `--app-toolbar` and the `scroll-padding-top` built on them have to stay one
 * number while a page is being read — a bar that pushed the document would move
 * every snap position on the home under the reader.
 */
export function GuestNotice() {
  const { t } = useTranslations();
  const session = useSession();
  const [isSilenced, dismiss] = useGuestNoticeSilence();
  const matchRoute = useMatchRoute();
  const band = useRef<HTMLDivElement>(null);

  const isGuest = Boolean(session.data?.user?.isAnonymous);

  /*
   * Three screens it stays off, each for its own reason.
   *
   * `/sign-in` is the answer to the question this asks — the header hides its
   * own invitation there for the same reason. The two editors size themselves
   * in `dvh` so they fit a phone without scrolling, and a bar pinned to the
   * bottom would sit on the palette; it is also the better moment, since the
   * guest session is opened by the save and the notice then greets its author
   * on the page they land on.
   *
   * `useMatchRoute` rather than a pathname comparison: it is typed against the
   * route tree, so renaming a route breaks the build instead of quietly putting
   * the notice back.
   */
  const inTheWay =
    Boolean(matchRoute({ to: '/sign-in' })) ||
    Boolean(matchRoute({ to: '/sprites/new' })) ||
    Boolean(matchRoute({ to: '/sprites/$spriteId/edit' }));

  const isOpen = !session.isPending && isGuest && !isSilenced && !inTheWay;

  /**
   * Closing takes the button out from under whoever pressed it, and focus left
   * on a removed node falls back to `<body>` — from where the next Tab starts
   * the page over, at the top, which is nowhere near where they were. The band
   * outlives the box for the reason below, so it can hold the place instead:
   * it stays where the notice was, last in the document, and a Shift+Tab out
   * of it reaches whatever the reader had tabbed past to get here.
   */
  const close = () => {
    const held = band.current?.contains(document.activeElement) ?? false;

    dismiss();
    // Before React has taken the box away: the state above is flushed after
    // this handler, so the button is still focused and still there.
    if (held) band.current?.focus();
  };

  return (
    // The band is mounted on every page and for every reader, empty until there
    // is something to say. A live region announces what *changes* inside it,
    // and one inserted with its content already in place has changed nothing —
    // at `polite` that is a region most screen readers pass over in silence.
    // Hence the role here rather than on the box, and hence the box being the
    // only half that is conditional. `ErrorText` is the other side of the same
    // rule: an `alert` does fire on insertion, a `status` has to be waiting.
    //
    // `status` rather than `alert` because it arrives with the page rather than
    // in answer to a gesture, so it is announced politely and interrupts
    // nothing.
    //
    // The band takes the width so the notice can be centred, and passes every
    // click straight through it: what is on either side of the box is the page,
    // and a reader aiming at a sprite there must reach it. `tabIndex={-1}`
    // makes it a focus target for `close` above and for nothing else — it is
    // not in the tab order.
    <div
      ref={band}
      role="status"
      tabIndex={-1}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none"
    >
      {/*
       * `z-40`: over the header, which is `z-30`, and under everything at
       * `z-50` — the dialogs, the menus, and the editor's full-screen stage.
       * A notice about the session has no business over a question being asked.
       */}
      {isOpen && (
        <div className="guest-notice-in pointer-events-auto flex w-full max-w-md items-start gap-3 border border-foreground bg-surface p-4">
          <div className="flex-1 space-y-2">
            <p className="text-body font-medium">
              {t('auth.guest.notice.title')}
            </p>
            <p className="text-body text-muted-foreground">
              {t('auth.guest.notice.body')}
            </p>
            {/* The same wording as the profile menu's item, because it is the
                same door — `/sign-in` reads the session and shows a guest the
                one button this is here for. */}
            <Button size="sm" asChild>
              <Link to="/sign-in">{t('header.signUp')}</Link>
            </Button>
          </div>

          <Button
            variant="ghost"
            size="sm"
            aria-label={t('common.close')}
            onClick={close}
            className="-mt-1 -mr-2 px-2"
          >
            <CloseIcon className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
