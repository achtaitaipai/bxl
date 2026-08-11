import { useInfiniteQuery } from '@tanstack/react-query';
import { JOKE_PAGE_SIZE, type JokeCategory } from '@repo/contract/joke';

import { trpc } from '#/lib/trpc';

// The server returns `nextCursor: null` on the last page; react-query wants
// `undefined` to stop asking. Both paginated lists share it.
const getNextPageParam = (lastPage: { nextCursor: string | null }) =>
  lastPage.nextCursor ?? undefined;

/** The public feed, optionally narrowed to one category. */
export const jokeListQueryOptions = (category?: JokeCategory) =>
  trpc.joke.list.infiniteQueryOptions(
    { category, limit: JOKE_PAGE_SIZE },
    { getNextPageParam },
  );

/** The signed-in user's own jokes. Scoped to the owner server-side. */
export const myJokesQueryOptions = () =>
  trpc.joke.mine.infiniteQueryOptions(
    { limit: JOKE_PAGE_SIZE },
    { getNextPageParam },
  );

export function useJokeListQuery(category?: JokeCategory, mine = false) {
  return useInfiniteQuery(
    mine ? myJokesQueryOptions() : jokeListQueryOptions(category),
  );
}

export function useMyJokesQuery() {
  return useInfiniteQuery(myJokesQueryOptions());
}
