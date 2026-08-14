/**
 * The server returns `nextCursor: null` on the last page; react-query wants
 * `undefined` to stop asking.
 *
 * In the shared tier rather than in a feature, because two of them paginate the
 * same way: the sprite feed and its two dialogs, and a profile's two tabs. They
 * are all keyset pages of the same shape, and one feature may not read another's
 * helper — see the rules in `apps/web/README.md`.
 */
export const getNextPageParam = (lastPage: { nextCursor: string | null }) =>
  lastPage.nextCursor ?? undefined;
