import { useEffect, useState } from 'react';

type UseInfiniteScrollOptions = {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  /**
   * TanStack Query's own `fetchNextPage` returns a promise, and it is the usual
   * argument here. Accepting it in the type is what says the result is ignored
   * on purpose — the query reports its own failures through `error`.
   */
  fetchNextPage: () => void | Promise<unknown>;
};

/**
 * Returns a ref callback for a sentinel element placed at the end of a list:
 * when it comes into view, the next page is requested.
 *
 * The node is held in state rather than a ref so that the effect re-runs when
 * the sentinel mounts or unmounts — a `useRef` would not notify anyone.
 */
export function useInfiniteScroll({
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: UseInfiniteScrollOptions) {
  const [sentinel, setSentinel] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!sentinel || !hasNextPage || isFetchingNextPage) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void fetchNextPage();
      },
      // Fire before the sentinel is actually on screen, so the reader rarely
      // catches the list running out.
      { rootMargin: '400px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sentinel, hasNextPage, isFetchingNextPage, fetchNextPage]);

  return setSentinel;
}
