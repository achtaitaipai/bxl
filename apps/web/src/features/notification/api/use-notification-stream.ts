import { useSubscription } from '@trpc/tanstack-react-query';
import { useEffect, useRef } from 'react';

import { trpc } from '#/lib/trpc';
import { useInvalidateNotifications } from '#/features/notification/api/invalidate-notifications';

/**
 * How long a dead stream waits before asking again.
 *
 * There is something to wait out. Everything the browser reconnects from on its
 * own — a dropped socket, a slept laptop — it has already retried by now; what
 * reaches here instead is an *answer* it will not retry, which in practice means
 * the rate limiter or a session that ended. Both want time rather than
 * insistence.
 */
const RETRY_AFTER_MS = 30_000;

/**
 * The live half of the feature: an SSE stream, open for as long as the reader is.
 *
 * Mount it once, in the shell. Every call to this hook is one more EventSource,
 * and a browser allows six connections per origin over HTTP/1.1 — a second one
 * per page would have the reader's *queries* queueing behind their own
 * notifications.
 *
 * What arrives is not written into the cache. It could be, and it would save a
 * round trip — but the badge beside the panel is a `count(*)` the server owns,
 * and hand-maintaining two derived numbers against a stream that also replays on
 * reconnect is how they come to disagree. Invalidating says « something changed,
 * ask again », which is the only claim this stream can make without duplicating
 * the server's arithmetic.
 *
 * Takes the reader's id rather than a boolean, for the reason the effect below
 * gives.
 */
export function useNotificationStream(readerId: string | undefined) {
  const invalidate = useInvalidateNotifications();

  const { status, reset } = useSubscription(
    // `undefined` rather than an object literal: `reset` is memoised on the hash
    // of the query key, which is built from this input — so a fresh object each
    // render would tear the stream down and open a new one on every render, and
    // a reconnect storm is exactly what the server's stream limiter is there to
    // refuse. The schema defaults it server-side, so there is nothing to send.
    trpc.notification.onNew.subscriptionOptions(undefined, {
      // Signed out the server answers UNAUTHORIZED, which is not one of the
      // codes tRPC retries — the stream would end in a terminal error rather
      // than waiting for a session that may yet arrive.
      enabled: Boolean(readerId),
      onData: () => void invalidate(),
    }),
  );

  /*
   * One reader swapped for another without the stream ever closing, which is
   * one flow exactly: a guest signing up or signing in.
   *
   * Nothing else would notice. The subscription's own effect watches the hash
   * of its query key and its `enabled` flag, and neither moves here — the input
   * is `undefined`, so who is asking is not in the key, and the session goes
   * from the guest straight to the account without passing through nobody. The
   * connection would stay open, addressed server-side to the guest id it
   * resolved once — a row `transferGuestContent` has just deleted — and the bus
   * is silent about a key nobody emits to. No error, no log, and no live
   * notification again until the tab is reloaded.
   *
   * Only the swap, hence the second guard: an arrival from nobody and a
   * departure to nobody are both `enabled` moving, which the hook already acts
   * on, and resetting on top of that would open the stream twice.
   */
  const openedFor = useRef(readerId);

  useEffect(() => {
    const previous = openedFor.current;
    openedFor.current = readerId;

    if (readerId && previous && previous !== readerId) reset();
  }, [readerId, reset]);

  useEffect(() => {
    if (status !== 'error') return;

    const timer = setTimeout(reset, RETRY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [status, reset]);
}
