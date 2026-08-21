import { useForm } from '@tanstack/react-form';
import { Button, Field, FormCard, Input } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import {
  handleFromName,
  NAME_MAX_LENGTH,
  updateProfileInput,
} from '@repo/contract/profile';

import { useProfileQuery } from '#/features/profile/api/get-profile';
import { useUpdateProfile } from '#/features/profile/api/update-profile';
import { apiErrorMessage } from '#/utils/api-error';
import { zodValidator } from '#/utils/form-validation';

type WelcomeFormProps = {
  /** The address the account was born at — the loader has already read it. */
  handle: string;
  /** Where the route sends a reader who has answered, either way. */
  onDone: () => void | Promise<void>;
};

/**
 * « You are Cobalt Newt. Keep it, or say what to call you instead. »
 *
 * One field, where `ProfileEditDialog` has three. The bio and the links are not
 * missing by oversight: a brand-new account has nothing to say in either, and a
 * first screen that asks three questions is a first screen people leave. They
 * are still *sent* — read out of the profile the loader put in the cache and
 * written back untouched — because `updateProfileInput` is a whole-form write,
 * and a reader who comes back to this page later must not have their bio
 * cleared by a screen that never showed it to them.
 *
 * The name is refused here on the same rule and by the same schema as anywhere
 * else, including « that one is taken » — which is a sentence that can only be
 * said to somebody who typed a name, and is exactly why the account was given a
 * drawn one instead of Google's. See `resolveName` in `@repo/auth`.
 */
export function WelcomeForm({ handle, onDone }: WelcomeFormProps) {
  const { t } = useTranslations();
  // Already in the cache: the route awaited it. `useQuery` rather than the
  // loader's own data because the mutation below invalidates it, and the field
  // should read what was saved.
  const { data: profile } = useProfileQuery(handle);
  const update = useUpdateProfile();

  const form = useForm({
    defaultValues: {
      name: profile?.name ?? '',
      bio: profile?.bio ?? '',
      links: profile?.links ?? [],
    },
    validators: { onSubmit: zodValidator(updateProfileInput, t) },
    onSubmit: ({ value }) =>
      update.mutate(value, { onSuccess: () => void onDone() }),
  });

  return (
    <FormCard
      title={t('welcome.title')}
      description={t('welcome.description')}
      submitLabel={t('welcome.submit')}
      pendingLabel={t('common.pending')}
      pending={update.isPending}
      error={update.error && apiErrorMessage(t, update.error)}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      secondary={
        <Button
          // Inside the <form>; without this it would submit it.
          type="button"
          variant="ghost"
          disabled={update.isPending}
          onClick={() => void onDone()}
        >
          {t('welcome.skip')}
        </Button>
      }
    >
      <form.Field name="name">
        {(field) => (
          <Field
            label={t('auth.field.name')}
            required
            // The address, shown as it is typed — the same hint the edit dialog
            // shows, for the same reason, and it matters more here: this is
            // where somebody learns they have an address at all.
            hint={t('profile.fieldNameHint', {
              handle: handleFromName(field.state.value) ?? handle,
            })}
            error={field.state.meta.errors[0]}
          >
            <Input
              name={field.name}
              autoComplete="name"
              required
              maxLength={NAME_MAX_LENGTH}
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
