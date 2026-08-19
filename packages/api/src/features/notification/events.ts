import type { NotificationListItem } from '#features/notification/service';
import { UserEventBus } from '#lib/events';

/**
 * What travels down a live stream: the same object the list renders, so a row
 * that arrived over the wire and a row that came back from a query are the same
 * shape and the client has nothing to reconcile.
 */
export type NotificationEvent = NotificationListItem;

/**
 * The one bus of the app, here rather than in `lib/` because the vocabulary is
 * this feature's — `lib/events` owns the plumbing and knows nothing about what
 * is being announced.
 */
export const notificationBus = new UserEventBus<NotificationEvent>();
