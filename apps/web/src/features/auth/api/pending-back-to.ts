import { useEffect } from 'react';
import { useRouter } from '@tanstack/react-router';

import type { BackTo } from '#/hooks/use-back-to';

/**
 * The way back, parked for the length of a round trip through Google.
 *
 * `useBackTo` keeps it on the history entry, and gives three reasons for that
 * over a cookie — one value per browser, « back » reading whichever tab wrote
 * last, and a trip to a server that has no use for it. All three still hold.
 * What does not is the assumption underneath: a history entry survives a
 * navigation inside the app, and signing in is no longer one. The browser leaves
 * for accounts.google.com and comes back to a document that has never run, with
 * a fresh entry and nothing written on it.
 *
 * So this is the smallest possible exception, and `sessionStorage` is what makes
 * it small: it is per tab, like the history it stands in for, so two readers
 * signing in from two tabs do not overwrite each other. It is written on the way
 * out, read once on the way back, and removed by the read.
 *
 * There is no intent parked alongside it, and there is no longer one to park:
 * the gestures a session used to be demanded for — liking, drawing, taking a
 * drawing up — open one where they stand, so nothing that was interrupted has
 * to survive a trip to another origin. What still goes through Google is
 * somebody deliberately signing in, and the only thing they are owed on the way
 * back is where they were. Which address that is travels in `?redirect=`; this
 * is the entry's own way back, the one thing the address never carried.
 */
const KEY = 'baxel:pending-back-to';

/**
 * Storage that is allowed not to be there.
 *
 * `sessionStorage` is not a plain object a page can count on: a browser told to
 * block site data for the origin throws `SecurityError` on the property access
 * itself, and some in-app webviews ship that way by default. The three
 * accessors below are reached from the shell's mount and from the sign-in
 * button, so an unhandled throw costs the whole app on every page, or the only
 * way into it. A way back is a courtesy — losing it silently is the trade.
 */
function withStorage<T>(run: (storage: Storage) => T): T | undefined {
  try {
    return run(sessionStorage);
  } catch {
    return undefined;
  }
}

export function rememberBackTo(from: BackTo | undefined): void {
  if (!from) {
    // Cleared rather than left: an abandoned sign-in from a page that had a way
    // back would otherwise hand it to whatever page finishes one next.
    forgetBackTo();

    return;
  }

  withStorage((storage) => {
    storage.setItem(KEY, JSON.stringify(from));
  });
}

export function forgetBackTo(): void {
  withStorage((storage) => {
    storage.removeItem(KEY);
  });
}

/**
 * The parked value, and it is gone once read.
 *
 * Parsed defensively for the reason `internalPath` is: this is storage the page
 * shares with anything else running on the origin, so a malformed value is
 * dropped rather than handed to the router.
 */
export function takeBackTo(): BackTo | undefined {
  const stored = withStorage((storage) => storage.getItem(KEY));

  if (typeof stored !== 'string') return undefined;
  forgetBackTo();

  try {
    const parsed: unknown = JSON.parse(stored);

    return isBackTo(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function isBackTo(value: unknown): value is BackTo {
  if (typeof value !== 'object' || value === null) return false;
  const { to, search } = value as Partial<BackTo>;

  // `to` is a pathname the router is about to be handed; the same three shapes
  // `internalPath` refuses are refused here, and for the same reason.
  return (
    typeof to === 'string' &&
    to.startsWith('/') &&
    !to.startsWith('//') &&
    !to.startsWith('/\\') &&
    typeof search === 'object' &&
    search !== null
  );
}

/**
 * Puts the parked way back onto the entry the reader landed on.
 *
 * Called once by the shell, on mount. There is no way to know from here whether
 * this landing is the one that came back from Google — and nothing has to know:
 * the value is written only on the way out and removed by the read, so at most
 * one landing ever finds anything. A reader who backs out of Google without
 * signing in finds it on the page they backed out to, which is the page it was
 * written on and where it was already true.
 *
 * `replace` rather than a push: this is not a step the reader took, it is the
 * step they are standing on being told what it always meant. `state` as an
 * updater so nothing else the entry carries is dropped on the way through.
 */
export function useRestoreBackTo(): void {
  const router = useRouter();

  useEffect(() => {
    const from = takeBackTo();

    if (!from) return;

    const { pathname, search } = router.state.location;

    void router.navigate({
      to: pathname,
      search,
      replace: true,
      state: (previous) => ({ ...previous, from }),
    });
    // Once, on mount: `router` is stable, and re-running this on a navigation
    // would be reading storage that the first run already emptied.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
