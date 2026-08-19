/**
 * The server returns `nextCursor: null` on the last page; react-query wants
 * `undefined` to stop asking.
 *
 * In the shared tier rather than in a feature, because three of them paginate
 * the same way: the sprite feed and its two dialogs, a profile's two tabs, and
 * the notification panel. They are all keyset pages of the same shape, and one
 * feature may not read another's helper — see the rules in `apps/web/README.md`.
 *
 * Generic in the cursor, because the two kinds in the app are not the same
 * type: the sprite lists encode a composed key as a string, the notifications
 * walk a monotonic integer id. A union would have every caller's page param
 * widen to both — which react-query then refuses, since the value handed back
 * has to be the one the next page is asked with. What is shared here is only the
 * question « is there another one ».
 */
export const getNextPageParam = <TCursor extends string | number>(lastPage: {
  nextCursor: TCursor | null;
}) => lastPage.nextCursor ?? undefined;
