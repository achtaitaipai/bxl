import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { z } from 'zod';

import { getSession } from '#/features/auth/api/session';
import { SignInForm } from '#/features/auth/components/sign-in-form';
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
  // `errorCallbackURL` this page hands it — a code for the log, never shown, so
  // it is taken as a boolean and no more. See `auth-error.ts`.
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
  },
  head: () => ({ meta: pageTitle(t('auth.signIn.title')) }),
  component: SignIn,
});

function SignIn() {
  const router = useRouter();
  const search = Route.useSearch();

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
    />
  );
}
