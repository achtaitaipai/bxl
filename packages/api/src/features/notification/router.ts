import {
  listNotificationsInput,
  notificationIdInput,
  onNewNotificationInput,
} from '@repo/contract/notification';
import { tracked } from '@trpc/server';

import { notificationBus } from '#features/notification/events';
import {
  countUnopened,
  listNotifications,
  listNotificationsSince,
  markOpened,
  markRead,
} from '#features/notification/service';
import { protectedProcedure, router } from '#lib/trpc';

/**
 * How much of a missed window is replayed inline on reconnect.
 *
 * Past this the reader is better served by the list refetching, which it does on
 * every event anyway — so the cap costs nothing but the illusion that a stream
 * is a complete log.
 */
const MAX_REPLAY = 50;

export const notificationRouter = router({
  // Every one of these is protected: a notification belongs to exactly one
  // person, and there is no signed-out view of any of it.
  list: protectedProcedure
    .input(listNotificationsInput)
    .query(({ ctx, input }) =>
      listNotifications({ ...input, recipientId: ctx.session.user.id }),
    ),

  unopened: protectedProcedure.query(({ ctx }) =>
    countUnopened({ recipientId: ctx.session.user.id }),
  ),

  markOpened: protectedProcedure.mutation(({ ctx }) =>
    markOpened({ recipientId: ctx.session.user.id }),
  ),

  markRead: protectedProcedure
    .input(notificationIdInput)
    .mutation(({ ctx, input }) =>
      markRead({ id: input.id, recipientId: ctx.session.user.id, t: ctx.t }),
    ),

  /**
   * The live stream, over SSE.
   *
   * Two halves that have to join without a seam: what was missed while the
   * connection was down, and what happens from now on. The order of the first
   * two statements is the whole trick — see below.
   */
  onNew: protectedProcedure
    .input(onNewNotificationInput)
    .subscription(async function* ({ ctx, input, signal }) {
      const recipientId = ctx.session.user.id;

      // Before the await, never after. `subscribe` attaches its listener
      // synchronously and buffers from this line, so a notification written
      // while the replay query below is in flight is delivered rather than
      // dropped into the gap between the two.
      //
      // `signal` is aborted by the HTTP server when the reader's socket goes
      // away; the bus combines it with the process's own shutdown signal, which
      // is what lets this server exit.
      const live = notificationBus.subscribe(recipientId, signal);

      let cursor = input.lastEventId ?? 0;

      try {
        if (cursor > 0) {
          const missed = await listNotificationsSince({
            recipientId,
            afterId: cursor,
            limit: MAX_REPLAY,
          });

          for (const item of missed) {
            cursor = item.id;
            yield tracked(String(item.id), item);
          }
        }

        for await (const [event] of live) {
          // The buffer may hold rows the replay above has just sent. Comparing
          // the cursor is what joins the two halves — and the reason the id has
          // to be monotonic rather than a uuid.
          if (event.id <= cursor) continue;
          cursor = event.id;
          yield tracked(String(event.id), event);
        }
      } finally {
        // For the one way out that does not go through the loop: the replay
        // query throwing between the `subscribe` above and the `for await`
        // below it. The listener was attached eagerly — that is the whole point
        // of the line's position — and nothing else would detach it until the
        // reader's socket goes, while `events.on` kept buffering for a stream
        // that had already ended. Idempotent, so the ordinary exits, which
        // release the iterator themselves, pay nothing for it.
        await live.return?.();
      }
    }),
});
