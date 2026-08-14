import { Link } from '@tanstack/react-router';
import { useForm } from '@tanstack/react-form';
import { Button, Field, Input } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { signInInput } from '@repo/contract/auth';

import { useSession } from '#/features/auth/api/session';
import { useSignIn } from '#/features/auth/api/sign-in';
import { useSignInAnonymous } from '#/features/auth/api/sign-in-anonymous';
import { AuthCard } from '#/features/auth/components/auth-card';
import { zodValidator } from '#/utils/form-validation';

type SignInFormProps = {
  /** Where to land once the session is live — the route decides. */
  onSuccess: () => void | Promise<void>;
  /**
   * The `?redirect=` the route arrived with, forwarded onto the sign-up link:
   * switching forms must not shed the page — or the action — being returned to.
   */
  redirect?: string;
};

export function SignInForm({ onSuccess, redirect }: SignInFormProps) {
  const { t } = useTranslations();
  const signIn = useSignIn();
  const signInAnonymous = useSignInAnonymous();
  // The route lets a guest back onto this page so they can upgrade to a real
  // account — but signing in anonymously twice is a 400, so no button for them.
  const { data: session } = useSession();
  const isGuest = Boolean(session?.user.isAnonymous);

  const form = useForm({
    defaultValues: { email: '', password: '' },
    validators: { onSubmit: zodValidator(signInInput, t) },
    onSubmit: ({ value }) =>
      signIn.mutate(value, { onSuccess: () => void onSuccess() }),
  });

  return (
    <AuthCard
      title={t('auth.signIn.title')}
      description={t('auth.signIn.description')}
      submitLabel={t('auth.signIn.submit')}
      pending={signIn.isPending || signInAnonymous.isPending}
      // Better Auth does not always fill the message in; fall back to our own.
      error={
        (signIn.error && (signIn.error.message || t('auth.signIn.failed'))) ||
        (signInAnonymous.error &&
          (signInAnonymous.error.message || t('auth.signIn.guestFailed')))
      }
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      secondary={
        !isGuest && (
          <Button
            // Inside the <form>; without this it would submit it.
            type="button"
            variant="outline"
            disabled={signIn.isPending || signInAnonymous.isPending}
            onClick={() =>
              signInAnonymous.mutate(undefined, {
                onSuccess: () => void onSuccess(),
              })
            }
          >
            {t('auth.signIn.guest')}
          </Button>
        )
      }
      footer={
        <>
          {t('auth.signIn.noAccount')}{' '}
          <Link
            to="/sign-up"
            search={{ redirect }}
            // The address the visitor is going back to travels in `redirect`,
            // and where they were before that on the entry — so switching to
            // the other form must carry both. See `useBackTo`.
            state={true}
            className="text-foreground hover:underline"
          >
            {t('auth.signIn.createAccount')}
          </Link>
        </>
      }
    >
      <form.Field name="email">
        {(field) => (
          <Field
            label={t('auth.field.email')}
            required
            error={field.state.meta.errors[0]}
          >
            <Input
              name={field.name}
              type="email"
              autoComplete="email"
              required
              placeholder={t('auth.field.emailPlaceholder')}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
          </Field>
        )}
      </form.Field>

      <form.Field name="password">
        {(field) => (
          <Field
            label={t('auth.field.password')}
            required
            error={field.state.meta.errors[0]}
          >
            <Input
              name={field.name}
              type="password"
              autoComplete="current-password"
              required
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
          </Field>
        )}
      </form.Field>
    </AuthCard>
  );
}
