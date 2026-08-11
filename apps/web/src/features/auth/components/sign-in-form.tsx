import { Link } from '@tanstack/react-router';
import { useForm } from '@tanstack/react-form';
import { Field, Input } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { signInInput } from '@repo/contract/auth';

import { useSignIn } from '#/features/auth/api/sign-in';
import { AuthCard } from '#/features/auth/components/auth-card';
import { zodValidator } from '#/utils/form-validation';

type SignInFormProps = {
  /** Where to land once the session is live — the route decides. */
  onSuccess: () => void | Promise<void>;
};

export function SignInForm({ onSuccess }: SignInFormProps) {
  const { t } = useTranslations();
  const signIn = useSignIn();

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
      pending={signIn.isPending}
      // Better Auth does not always fill the message in; fall back to our own.
      error={signIn.error && (signIn.error.message || t('auth.signIn.failed'))}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      footer={
        <>
          {t('auth.signIn.noAccount')}{' '}
          <Link to="/sign-up" className="text-foreground hover:underline">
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
