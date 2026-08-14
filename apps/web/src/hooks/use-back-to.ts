import { useLocation } from '@tanstack/react-router';

/**
 * A page, as the two props a `Link` takes to reach it.
 *
 * The pathname and the search kept apart rather than joined into an href: `to`
 * is a pathname and nothing else — the router never splits it on `?` — and a
 * single string would have to be encoded on the way in and parsed on the way
 * out, twice over for a page reached from a page. That is how `%2F` turns into
 * `%252F`.
 */
export type BackTo = {
  to: string;
  search: Record<string, unknown>;
};

/**
 * Where a reader who arrived by the address itself is sent instead — a shared
 * link, a typed URL. The one page every visitor has.
 */
export const BACK_TO_HOME: BackTo = { to: '/', search: {} };

/**
 * The way back travels in the history entry rather than in the address.
 *
 * It is not a property of the page being opened — two readers reach the same
 * sprite from two different feeds — but of the step that opened it, and a step
 * is exactly what a history entry is. Three things follow, and each of them is
 * a reason this is not a search param:
 *
 * - back and forward restore the right one, because the browser hands back the
 *   value written on the entry being restored rather than the last value
 *   anything wrote anywhere;
 * - a shared address carries the sprite and nothing of whoever shared it;
 * - and it cannot be forged. A link from another site writes your query string;
 *   it cannot write your history state. So this value needs no guard, unlike
 *   `?redirect=` on sign-in — see `internalPath`.
 *
 * A cookie has none of the three: one value per browser, so two tabs overwrite
 * each other, « back » reads whichever was written last, and it rides on every
 * request to a server that has no use for it.
 */
declare module '@tanstack/history' {
  interface HistoryState {
    from?: BackTo;
  }
}

/**
 * The page being read, for the pages opened from it to come back to.
 *
 * Two selectors rather than one returning the pair: a selector that builds an
 * object hands the store a new identity on every read, and the router asks for
 * `structuralSharing` before it will accept one. Both of these are stable as
 * they are — a string, and the search object the location was parsed into.
 *
 * Read once by the list and handed down, never by the cell: a grid holds a
 * hundred cells, and a hundred subscriptions would re-render the lot every time
 * the reader changes the size of the tiles.
 */
export function useBackTo(): BackTo {
  const to = useLocation({ select: (location) => location.pathname });
  const search = useLocation({ select: (location) => location.search });

  return { to, search };
}
