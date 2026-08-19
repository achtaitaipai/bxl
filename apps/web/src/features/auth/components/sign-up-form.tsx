import { Link } from '@tanstack/react-router';
import { useForm } from '@tanstack/react-form';
import { Field, FormCard, Input } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { MIN_PASSWORD_LENGTH, signUpInput } from '@repo/contract/auth';
import { NAME_MAX_LENGTH } from '@repo/contract/profile';

import { useSignUp } from '#/features/auth/api/sign-up';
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
    <FormCard
      title={t('auth.signUp.title')}
      description={t('auth.signUp.description')}
      submitLabel={t('auth.signUp.submit')}
      pendingLabel={t('common.pending')}
      pending={signUp.isPending}
      // Better Auth does not always fill the message in; fall back to our own.
      error={signUp.error && (signUp.error.message || t('auth.signUp.failed'))}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      // Stated rather than ticked: the terms bind whoever creates an account,
      // so a checkbox would be a box every visitor has to tick before the only
      // button on the screen works. What it has to be is legible at the moment
      // the account is created, which is where this sits.
      //
      // And it is not what licenses a drawing — the terms bind an account, and
      // a drawing is released by the gesture that publishes it, one sprite at a
      // time. A visitor drawing as a guest never sees this form at all, which is
      // why `LicenseNotice` stands beside every publish button rather than here.
      consent={
        <p className="text-xs text-muted-foreground">
          {t('auth.signUp.terms')}{' '}
          <Link to="/terms" className="text-foreground hover:underline">
            {t('auth.signUp.termsLink')}
          </Link>
        </p>
      }
      footer={
        <>
          {t('auth.signUp.hasAccount')}{' '}
          <Link
            to="/sign-in"
            search={{ redirect }}
            // Both halves of the way back travel across — see the same prop on
            // the sign-in form's own footer.
            state={true}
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
              // The same bound the profile form has: the name is chosen here
              // and edited there, and a field that took more in one of the two
              // would only be handing the schema a refusal to phrase.
              maxLength={NAME_MAX_LENGTH}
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
    </FormCard>
  );
}
