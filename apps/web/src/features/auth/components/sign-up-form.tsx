import { Link } from '@tanstack/react-router';
import { useForm } from '@tanstack/react-form';
import { Field, Input } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { MIN_PASSWORD_LENGTH, signUpInput } from '@repo/contract/auth';

import { useSignUp } from '#/features/auth/api/sign-up';
import { AuthCard } from '#/features/auth/components/auth-card';
import { zodValidator } from '#/utils/form-validation';

type SignUpFormProps = {
  /** Where to land once the session is live — the route decides. */
  onSuccess: () => void | Promise<void>;
  /**
   * The `?redirect=` the route arrived with, forwarded onto the sign-in link:
   * switching forms must not shed the page — or the action — being returned to.
   */
  redirect?: string;
};

export function SignUpForm({ onSuccess, redirect }: SignUpFormProps) {
  const { t } = useTranslations();
  const signUp = useSignUp();

  const form = useForm({
    defaultValues: { name: '', email: '', password: '' },
    // The same floor Better Auth is configured with — see @repo/contract/auth.
    validators: { onSubmit: zodValidator(signUpInput, t) },
    onSubmit: ({ value }) =>
      signUp.mutate(value, { onSuccess: () => void onSuccess() }),
  });

  return (
    <AuthCard
      title={t('auth.signUp.title')}
      description={t('auth.signUp.description')}
      submitLabel={t('auth.signUp.submit')}
      pending={signUp.isPending}
      // Better Auth does not always fill the message in; fall back to our own.
      error={signUp.error && (signUp.error.message || t('auth.signUp.failed'))}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      footer={
        <>
          {t('auth.signUp.hasAccount')}{' '}
          <Link
            to="/sign-in"
            search={{ redirect }}
            className="text-foreground hover:underline"
          >
            {t('auth.signUp.signIn')}
          </Link>
        </>
      }
    >
      <form.Field name="name">
        {(field) => (
          <Field
            label={t('auth.field.name')}
            required
            error={field.state.meta.errors[0]}
          >
            <Input
              name={field.name}
              autoComplete="name"
              required
              placeholder={t('auth.field.namePlaceholder')}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
          </Field>
        )}
      </form.Field>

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
            hint={t('common.minLength', { count: MIN_PASSWORD_LENGTH })}
          >
            <Input
              name={field.name}
              type="password"
              autoComplete="new-password"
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
