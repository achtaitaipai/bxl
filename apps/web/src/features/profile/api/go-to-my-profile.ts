import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';

import { getMyProfile } from '#/features/profile/api/get-profile';

/**
 * « Back to my own page », for the screens that end there.
 *
 * Three of them: a sprite saved, a sprite deleted, and an account just opened.
 * All three used to navigate to `/my-sprites`, which was one fixed address and
 * needed nothing looked up. A profile is addressed by its handle, and the handle
 * is deliberately not in the session — see the note on `user_profile` in
 * `@repo/db` — so somebody has to read it, and this is that somebody.
 *
 * `ensureQueryData` rather than a fetch: after the first call the handle is in
 * the cache and the navigation is synchronous in all but name.
 *
 * The gallery is the fallback for an account with no profile row, which is a
 * state the joins tolerate and nothing should ever reach. Better than throwing
 * at the end of a save that succeeded.
 */
export function useGoToMyProfile() {
  const router = useRouter();
  const queryClient = useQueryClient();

  return useCallback(async () => {
    const profile = await getMyProfile(queryClient);

    await router.navigate(
      profile
        ? { to: '/u/$handle', params: { handle: profile.handle }, search: {} }
        : { to: '/', search: {} },
    );
  }, [queryClient, router]);
}
