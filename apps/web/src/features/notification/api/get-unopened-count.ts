import { useQuery } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';

/**
 * The number on the bell, and its own query rather than a field on the list.
 *
 * The list is paginated and its pages are cached one by one, so a total riding
 * along would be recomputed for every page scrolled and go stale on the ones
 * nobody scrolls back to — the same call `sprite.count` makes beside the feed.
 * It is also the only one of the two the header always needs: the panel's rows
 * are asked for when it opens, this is read from the first paint.
 *
 * No `enabled`, unlike its neighbour: the bell is only rendered for a reader
 * there is something to notify, so there is no page on which this query is
 * mounted and unwanted.
 */
export function useUnopenedCountQuery() {
  return useQuery(trpc.notification.unopened.queryOptions());
}
