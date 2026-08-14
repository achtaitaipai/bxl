import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { z } from 'zod';

import { getSession } from '#/features/auth/api/session';
import { SignUpForm } from '#/features/auth/components/sign-up-form';
import { useGoToMyProfile } from '#/features/profile/api/go-to-my-profile';
import { pageTitle } from '#/utils/document-title';
import { internalPath } from '#/utils/internal-path';

// Same schema and same reasons as /sign-in: a visitor sent to sign in may
// choose to sign up instead, and the return address must survive the switch.
const searchInput = z.object({
  redirect: internalPath.optional().catch(undefined),
});

export const Route = createFileRoute('/sign-up')({
  validateSearch: searchInput,
  beforeLoad: async ({ context }) => {
    const session = await getSession(context.queryClient);
    // A guest may pass: signing up from their session is what upgrades it to
    // a real account — see the same carve-out on /sign-in.
    if (session && !session.user.isAnonymous) {
      throw redirect({ to: '/' });
    }
  },
  head: () => ({ meta: pageTitle(t('auth.signUp.title')) }),
  component: SignUp,
});

function SignUp() {
  const router = useRouter();
  const search = Route.useSearch();
  const goToMyProfile = useGoToMyProfile();

  return (
    <SignUpForm
      // Their own profile only when nothing asked to come back somewhere: a new
      // account with no history is best greeted by its own empty page, but a
      // visitor interrupted mid-action gets the page — and the intent — they
      // came from. `state: true` for the same reason as on /sign-in: what the
      // reader was in the middle of is in the address, and where they were is on
      // the entry.
      //
      // The profile is reached through the hook rather than named here, because
      // its address is the handle the sign-up hook has just minted — see
      // `useGoToMyProfile`.
      onSuccess={() =>
        search.redirect
          ? router.navigate({ to: search.redirect, state: true })
          : goToMyProfile()
      }
      redirect={search.redirect}
    />
  );
}
