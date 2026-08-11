import type { InfiniteData } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { JokeListItem } from '@repo/api';

import { trpc, trpcClient } from '#/lib/trpc';

/**
 * As much of a cached page as this file touches. `setQueriesData` does not read
 * the data type off the filter it is given, so it has to be named — and naming
 * only `items` keeps the rest of the page (its cursor) out of the restatement.
 * The spread below preserves those fields at runtime.
 */
type JokeFeed = InfiniteData<{ items: JokeListItem[] }>;

/**
 * Likes or unlikes a joke, optimistically.
 *
 * Unlike every other joke mutation this one deliberately does **not** go
 * through `useInvalidateJokes`. The feed is ranked by the like count, so a
 * refetch would re-sort the list under the reader and make the card they just
 * clicked jump somewhere else. Only that card is rewritten, in place, in every
 * cached list at once; the new order comes with the next natural refetch.
 */
export function useToggleJokeLike() {
  const queryClient = useQueryClient();

  // The two paginated lists, named rather than matched on `joke.pathKey()`:
  // that key also covers `byId`, which is a single row and has no pages to
  // walk. Both can be showing the same joke, so both are touched.
  const feeds = () => [
    trpc.joke.list.infiniteQueryFilter(),
    trpc.joke.mine.infiniteQueryFilter(),
  ];

  /** Rewrites one joke inside one cached list, wherever its pages hold it. */
  const rewriteJoke =
    (id: string, update: (joke: JokeListItem) => JokeListItem) =>
    (data: JokeFeed | undefined) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.map((item) =>
            item.id === id ? update(item) : item,
          ),
        })),
      };

  /** …and in every cached list at once. */
  const patchJoke = (
    id: string,
    update: (joke: JokeListItem) => JokeListItem,
  ) => {
    for (const filter of feeds()) {
      queryClient.setQueriesData<JokeFeed>(filter, rewriteJoke(id, update));
    }
  };

  // The delta is applied to each cached copy rather than computed once: two
  // lists hold two snapshots of the same joke, and they need not agree.
  const shift = (id: string, liked: boolean) =>
    patchJoke(id, (joke) => ({
      ...joke,
      likedByMe: liked,
      likeCount: Math.max(0, joke.likeCount + (liked ? 1 : -1)),
    }));

  return useMutation({
    // Two procedures, one hook: the caller says where it is going, and the
    // request stays idempotent if it has to be retried.
    mutationFn: ({ id, liked }: { id: string; liked: boolean }) =>
      liked
        ? trpcClient.joke.like.mutate({ id })
        : trpcClient.joke.unlike.mutate({ id }),

    onMutate: async ({ id, liked }) => {
      // A refetch already in flight would land after the patch below and undo
      // it, so it is cancelled first — and the snapshot has to be taken with
      // nothing else writing to these entries.
      await Promise.all(
        feeds().map((filter) => queryClient.cancelQueries(filter)),
      );

      const snapshot = feeds().flatMap((filter) =>
        queryClient.getQueriesData<JokeFeed>(filter),
      );

      shift(id, liked);

      return { snapshot };
    },

    onError: (_error, { id }, context) => {
      // What the card held before, put back — rather than the same shift the
      // other way, which would be applied to whatever number is there now. A
      // refetch that landed in between already carries the server's count, and
      // subtracting from it corrupts it.
      //
      // Only this joke is restored, not the whole entry: another card may have
      // a like of its own in flight, and it is not this failure's to undo.
      for (const [key, data] of context?.snapshot ?? []) {
        const previous = data?.pages
          .flatMap((page) => page.items)
          .find((item) => item.id === id);

        if (previous) {
          queryClient.setQueryData<JokeFeed>(
            key,
            rewriteJoke(id, () => previous),
          );
        }
      }
    },

    // The server counts the rows; its number wins over the guess above.
    onSuccess: ({ likeCount, likedByMe }, { id }) =>
      patchJoke(id, (joke) => ({ ...joke, likeCount, likedByMe })),
  });
}
