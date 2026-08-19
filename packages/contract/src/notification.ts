import { z } from 'zod';

// What a notification can be about. Two so far, and both are things done to a
// sprite by someone who is not its author — which is what makes one worth
// telling the author about.
export const NOTIFICATION_TYPES = ['like', 'fork'] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_LIKE = 'like' satisfies NotificationType;
export const NOTIFICATION_FORK = 'fork' satisfies NotificationType;

// One page, for both sides: the server default and the size the client asks for.
export const NOTIFICATION_PAGE_SIZE = 20;

/**
 * A notification's id, and an integer where every other id in this app is a
 * uuid.
 *
 * The stream is why. On reconnect the browser hands back the last id it saw and
 * the server has to answer « here is what came after it » — a question a v4
 * uuid cannot be asked. The column is monotonic instead, so the id doubles as
 * the ordering key, and the list below paginates on one column rather than on
 * the composed cursor the sprite feed has to carry.
 */
export const notificationId = z.number().int().positive();

export const notificationIdInput = z.object({ id: notificationId });

export const listNotificationsInput = z.object({
  limit: z.number().int().min(1).max(50).default(NOTIFICATION_PAGE_SIZE),
  // The id of the last row rendered, and nothing else: the column it walks is
  // unique and monotonic, so the page after it is one comparison.
  cursor: notificationId.optional(),
});

/**
 * What the live stream takes.
 *
 * `lastEventId` is not optional decoration: tRPC merges the resumption cursor
 * *into the input object* before it is validated — from the `Last-Event-ID`
 * header the browser resends on its own reconnects, and from the `?lastEventId=`
 * query the client adds on the ones it initiates. `z.object` strips keys it does
 * not name, so a schema without this field drops the cursor in silence and every
 * reconnect replays nothing.
 *
 * Coerced because it arrives as a string over both of those paths, and
 * defaulted because the very first connection sends no input at all.
 */
export const onNewNotificationInput = z
  .object({ lastEventId: z.coerce.number().int().positive().optional() })
  .default({});

export type ListNotificationsInput = z.infer<typeof listNotificationsInput>;
export type NotificationIdInput = z.infer<typeof notificationIdInput>;
export type OnNewNotificationInput = z.infer<typeof onNewNotificationInput>;
