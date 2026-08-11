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
      onSuccess={() => router.navigate({ to: search.redirect ?? '/' })}
      redirect={search.redirect}
    />
  );
}
