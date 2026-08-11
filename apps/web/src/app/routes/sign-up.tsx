import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { t } from '@repo/i18n';

import { getSession } from '#/features/auth/api/session';
import { SignUpForm } from '#/features/auth/components/sign-up-form';
import { pageTitle } from '#/utils/document-title';

export const Route = createFileRoute('/sign-up')({
  beforeLoad: async ({ context }) => {
    if (await getSession(context.queryClient)) {
      throw redirect({ to: '/' });
    }
  },
  head: () => ({ meta: pageTitle(t('auth.signUp.title')) }),
  component: SignUp,
});

function SignUp() {
  const router = useRouter();

  return <SignUpForm onSuccess={() => router.navigate({ to: '/my-jokes' })} />;
}
