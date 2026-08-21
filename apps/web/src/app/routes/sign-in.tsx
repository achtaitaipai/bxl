import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { BANNED_SIGN_IN_ERROR } from '@repo/contract/moderation';
import { z } from 'zod';

import { getSession } from '#/features/auth/api/session';
import { SignInForm } from '#/features/auth/components/sign-in-form';
import {
  getMyProfile,
  useMyProfileQuery,
} from '#/features/profile/api/get-profile';
import { pageTitle } from '#/utils/document-title';
import { internalPath } from '#/utils/internal-path';

// Same shape as the home route's filter: parsing drops the keys the route does
// not declare, and `.catch` turns a value it will not accept — here anything
// that is not a path within this app — into the default rather than an error.
// The key stays optional, so `<Link to="/sign-in" />` elsewhere does not have
// to pass a search object.
const searchInput = z.object({
  redirect: internalPath.optional().catch(undefined),
  // What a failed callback comes back as. Better Auth appends it to the
  // `errorCallbackURL` this page hands it — a code for the log, and for all but
  // one value it is taken as a boolean and no more. See `auth-error.ts`, and
  // `BANNED_SIGN_IN_ERROR` for the exception.
  error: z.string().optional().catch(undefined),
});

export const Route = createFileRoute('/sign-in')({
  validateSearch: searchInput,
  beforeLoad: async ({ context, search }) => {
    const session = await getSession(context.queryClient);
    // Already signed in: nothing to do here. A guest is the exception — this
    // page is how a guest becomes someone: Better Auth links the accounts and
    // retires the anonymous user when their session signs in for real.
    if (session && !session.user.isAnonymous) {
      throw redirect({ to: search.redirect ?? '/' });
    }

    // Whatever is left is a guest or nobody, and the loader below is the only
    // thing that needs to tell them apart.
    return { isGuest: Boolean(session) };
  },
  loader: async ({ context: { isGuest, queryClient } }) => {
    // Awaited rather than left to the copy of this query the header mounts.
    // That one is in flight while `beforeLoad` waits on the session, and lands
    // a round trip later — so a guest reloading this page would read « your
    // drawings come with you » beside a reel of faces belonging to nobody, on
    // the one screen whose job is to show them their own.
    //
    // Signed out there is nothing to wait for: the query answers null, and the
    // reel is what the page is supposed to show.
    if (isGuest) await getMyProfile(queryClient);
  },
  head: () => ({ meta: pageTitle(t('auth.signIn.title')) }),
  component: SignIn,
});

function SignIn() {
  const router = useRouter();
  const search = Route.useSearch();
  // The face and the address a guest already has, so the page can show what
  // they are about to keep rather than what somebody else might be given.
  //
  // Read here rather than inside the form, because `features/auth` may not
  // import `features/profile` — the route is the seam the README sanctions, the
  // way `AppHeader` is for the account menu. It costs no request: the loader
  // above put it in the cache, and the header asks for the same entry.
  //
  // Unconditional, and it needs no « is this a guest » of its own: `beforeLoad`
  // sends every other session away, so whoever renders this page is signed out
  // — where the query answers null — or is the guest whose profile this is.
  const myProfile = useMyProfileQuery();

  return (
    <SignInForm
      // The guest door alone comes back through here — Google leaves the page.
      // `state: true` hands the entry's state to the one being pushed: the
      // interrupted page's own way back travelled here with the reader, and
      // dropping it would land them somewhere they cannot leave the way they
      // came. See `useBackTo`.
      onSuccess={() =>
        router.navigate({ to: search.redirect ?? '/', state: true })
      }
      redirect={search.redirect}
      failed={Boolean(search.error)}
      // The one code this page reads rather than counts. `@repo/auth` throws it
      // out of the session hook, and Better Auth carries an `APIError`'s `code`
      // into `?error=` on its way to `onAPIError.errorURL` — which is this page.
      banned={search.error === BANNED_SIGN_IN_ERROR}
      guest={myProfile.data ?? undefined}
    />
  );
}
