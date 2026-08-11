import { useQuery } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';

/**
 * A single joke, for the edit screen. `byId` is scoped to the owner
 * server-side: someone else's joke reads as a 404 here, whatever the id in the
 * URL.
 */
export const jokeQueryOptions = (id: string) =>
  trpc.joke.byId.queryOptions({ id });

export function useJokeQuery(id: string) {
  return useQuery(jokeQueryOptions(id));
}
