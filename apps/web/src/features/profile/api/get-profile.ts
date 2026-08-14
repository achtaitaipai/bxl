import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { SPRITE_PAGE_SIZE } from '@repo/contract/sprite';

import { FEED_STALE_TIME } from '#/lib/query-client';
import { trpc } from '#/lib/trpc';
import { getNextPageParam } from '#/utils/pagination';

/**
 * Everything `/u/<handle>` reads.
 *
 * The two tabs go through `getNextPageParam` and `FEED_STALE_TIME` like the
 * home feed does, and for the same reason: they are the same list under a
 * different filter, and a reader steps out of one into a fiche and comes back.
 */

export const profileQueryOptions = (handle: string) =>
  trpc.profile.byHandle.queryOptions(
    { handle },
    // Shorter-lived than a feed: this is the one query a reader invalidates by
    // editing the very page they are on, and the header under it — name, bio,
    // links — is what they just changed.
    { staleTime: FEED_STALE_TIME },
  );

export const profileSpritesQueryOptions = (handle: string) =>
  trpc.profile.sprites.infiniteQueryOptions(
    { handle, limit: SPRITE_PAGE_SIZE },
    { getNextPageParam, staleTime: FEED_STALE_TIME },
  );

export const profileLikesQueryOptions = (handle: string) =>
  trpc.profile.likes.infiniteQueryOptions(
    { handle, limit: SPRITE_PAGE_SIZE },
    { getNextPageParam, staleTime: FEED_STALE_TIME },
  );

/** The reader's own drafts — the strip only they see, on their own profile. */
export const profileDraftsQueryOptions = () =>
  trpc.profile.drafts.infiniteQueryOptions(
    { limit: SPRITE_PAGE_SIZE },
    { getNextPageParam, staleTime: FEED_STALE_TIME },
  );

/**
 * The reader's own profile, or null signed out.
 *
 * What the header points « mon profil » at, and what every screen ending on
 * one's own page reads its address from — see `useGoToMyProfile`. Cached like
 * the session it follows: the handle only changes when its owner changes it, and
 * `useUpdateProfile` invalidates this by hand when they do.
 */
export const myProfileQueryOptions = () =>
  trpc.profile.me.queryOptions(undefined, { staleTime: FEED_STALE_TIME });

/** The imperative read a route's `beforeLoad` needs, before there is a component. */
export function getMyProfile(queryClient: QueryClient) {
  return queryClient.ensureQueryData(myProfileQueryOptions());
}

export function useProfileQuery(handle: string) {
  return useQuery(profileQueryOptions(handle));
}

export function useMyProfileQuery() {
  return useQuery(myProfileQueryOptions());
}

/**
 * `enabled` rather than both lists subscribed at once: the page renders one tab
 * and the loader prefetches that one, so a query mounted for the other would
 * fetch a list nobody is looking at — and fetch it on every profile opened.
 */
export function useProfileSpritesQuery(handle: string, enabled: boolean) {
  return useInfiniteQuery({ ...profileSpritesQueryOptions(handle), enabled });
}

export function useProfileLikesQuery(handle: string, enabled: boolean) {
  return useInfiniteQuery({ ...profileLikesQueryOptions(handle), enabled });
}

export function useProfileDraftsQuery(enabled: boolean) {
  return useInfiniteQuery({ ...profileDraftsQueryOptions(), enabled });
}
