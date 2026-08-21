import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { z } from 'zod';

import {
  getMyProfile,
  profileQueryOptions,
} from '#/features/profile/api/get-profile';
import { useGoToMyProfile } from '#/features/profile/api/go-to-my-profile';
import { WelcomeForm } from '#/features/profile/components/welcome-form';
import { pageTitle } from '#/utils/document-title';
import { internalPath } from '#/utils/internal-path';

// The same schema and the same reasons as /sign-in — with one more: this page
// is reached by a redirect from Better Auth's callback rather than by a link,
// so the address arrives having been round-tripped through a server and stored
// in a verification row. `internalPath` is what makes that survivable: whatever
// comes back is a path inside this app or it is nothing.
const searchInput = z.object({
  redirect: internalPath.optional().catch(undefined),
});

/**
 * The first screen of a brand-new account, and the only one that is optional.
 *
 * Reached from `newUserCallbackURL` — Better Auth knows which side of the door
 * somebody came out of, so nothing here has to be remembered in a column. A
 * reader who finds their way back later just gets a rename form, which is what
 * this is.
 *
 * What it asks is the one thing Google could not tell us: what to call somebody.
 * The account already has a name — `randomName()` drew one so that the byline
 * under their first sprite would read as a person either way — so this is an
 * offer, not a gate. « Skip » is a real answer.
 */
export const Route = createFileRoute('/_authenticated/welcome')({
  validateSearch: searchInput,
  loader: async ({ context: { queryClient } }) => {
    const profile = await getMyProfile(queryClient);

    // An account with no profile row is a bug on our side — see `getMyProfile`
    // — and there is nothing to rename. The feed is a better answer than a form
    // over nothing.
    if (!profile) throw redirect({ to: '/' });

    // Awaited rather than prefetched: the form's defaults are read at mount, and
    // a field that fills in a moment later is one somebody has already started
    // typing into.
    await queryClient.ensureQueryData(profileQueryOptions(profile.handle));

    return { handle: profile.handle };
  },
  head: () => ({ meta: pageTitle(t('welcome.title')) }),
  component: Welcome,
});

function Welcome() {
  const router = useRouter();
  const search = Route.useSearch();
  const { handle } = Route.useLoaderData();
  const goToMyProfile = useGoToMyProfile();

  return (
    <WelcomeForm
      handle={handle}
      // Saving and skipping land in the same place, which is the point: being
      // new must not cost somebody the thing they came to do. A reader
      // interrupted mid-like goes back to the sprite; one who arrived by the
      // front door gets their own page, empty and theirs — the same greeting
      // sign-up used to give, through the hook that reads the address off the
      // handle they may have just changed.
      //
      // `state: true` for the reason /sign-in gives, except that after a round
      // trip through Google there is usually nothing left on the entry to hand
      // on — `pending-back-to` is what puts it back.
      onDone={() =>
        search.redirect
          ? router.navigate({ to: search.redirect, state: true })
          : goToMyProfile()
      }
    />
  );
}
