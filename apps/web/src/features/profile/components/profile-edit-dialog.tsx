import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useForm } from '@tanstack/react-form';
import type { ProfileDetail } from '@repo/api';
import {
  Button,
  Dialog,
  DialogBackdrop,
  DialogCloseTrigger,
  DialogContent,
  DialogPortal,
  DialogPositioner,
  DialogTitle,
  DialogTrigger,
  Field,
  Input,
  Textarea,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import {
  BIO_MAX_LENGTH,
  handleFromName,
  NAME_MAX_LENGTH,
  PROFILE_LINKS_MAX,
  updateProfileInput,
} from '@repo/contract/profile';

import { useUpdateProfile } from '#/features/profile/api/update-profile';
import { apiErrorMessage } from '#/utils/api-error';
import { zodValidator } from '#/utils/form-validation';

type ProfileEditDialogProps = {
  profile: ProfileDetail;
};

/**
 * The whole profile, edited in place.
 *
 * A dialog rather than a route of its own: everything it writes is on the page
 * behind it, and the reader should be able to see what they are changing. It
 * submits once — see `updateProfileInput` for why the write is whole rather than
 * per field.
 *
 * Mounted only while open, keyed on nothing: the form's defaults are read at
 * mount, so closing and reopening after a save shows what was saved rather than
 * what was typed the time before.
 */
export function ProfileEditDialog({ profile }: ProfileEditDialogProps) {
  const { t } = useTranslations();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={(details) => setOpen(details.open)}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {t('profile.edit')}
        </Button>
      </DialogTrigger>
      <DialogPortal>
        <DialogBackdrop className="fixed inset-0 z-50 bg-foreground/50" />
        <DialogPositioner className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <DialogContent className="flex max-h-[85dvh] w-full max-w-lg flex-col border border-foreground bg-surface outline-none">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-foreground px-4 py-3">
              <DialogTitle className="font-mono text-label tracking-[0.16em] uppercase">
                {t('profile.editTitle')}
              </DialogTitle>
              <DialogCloseTrigger
                aria-label={t('common.close')}
                className="cursor-pointer px-1 text-lg leading-none text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span aria-hidden>×</span>
              </DialogCloseTrigger>
            </div>

            {open && (
              <ProfileForm profile={profile} onDone={() => setOpen(false)} />
            )}
          </DialogContent>
        </DialogPositioner>
      </DialogPortal>
    </Dialog>
  );
}

function ProfileForm({
  profile,
  onDone,
}: {
  profile: ProfileDetail;
  onDone: () => void;
}) {
  const { t } = useTranslations();
  const navigate = useNavigate();
  const update = useUpdateProfile();

  const form = useForm({
    defaultValues: {
      name: profile.name,
      bio: profile.bio,
      links: profile.links,
    },
    // The same object the procedure validates with, so the dialog cannot
    // disagree with the server about what it will accept.
    validators: { onSubmit: zodValidator(updateProfileInput, t) },
    onSubmit: ({ value }) =>
      update.mutate(value, {
        onSuccess: () => {
          onDone();

          // A rename moves the address, so the reader is left standing on one
          // that no longer resolves. Derived here with the very function the
          // server derived it with — the two must agree, and there is only one
          // of them. Replacing rather than pushing: the old address is not a
          // page to go back to, it is a page that is gone.
          const handle = handleFromName(value.name);

          if (handle && handle !== profile.handle) {
            void navigate({
              to: '/u/$handle',
              params: { handle },
              search: {},
              replace: true,
            });
          }
        },
      }),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        {/* No avatar here. It is chosen from the page of the drawing being
            worn — see `SetAvatarButton` — so this form is about what somebody
            says, not about what they look like. */}
        <form.Field name="name">
          {(field) => (
            <Field
              label={t('auth.field.name')}
              required
              // The address, shown as it is typed rather than after the save:
              // this is the one field whose consequence the reader cannot see
              // in the field itself, and a rename breaks the links they have
              // already handed out. Derived with the same function the server
              // will use — see `handleFromName`. It falls back to the address
              // they already have while the name is momentarily unfoldable, so
              // the line never blinks empty mid-word.
              hint={t('profile.fieldNameHint', {
                handle: handleFromName(field.state.value) ?? profile.handle,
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

        <form.Field name="bio">
          {(field) => (
            <Field
              label={t('profile.fieldBio')}
              error={field.state.meta.errors[0]}
            >
              <Textarea
                name={field.name}
                rows={3}
                maxLength={BIO_MAX_LENGTH}
                placeholder={t('profile.fieldBioPlaceholder')}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>

        <form.Field name="links" mode="array">
          {(links) => (
            <div className="flex flex-col gap-2">
              <p className="font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
                {t('profile.fieldLinks')}
              </p>

              {links.state.value.map((_, index) => (
                // Keyed by position, which is what a link *is* here — the rows
                // hold no id, and `position` is half the primary key behind
                // them. See `user_link` in `@repo/db`.
                <form.Field key={index} name={`links[${index}]`}>
                  {(field) => (
                    // No `Field` around it: that component pairs one control
                    // with one label, and these rows share the heading above
                    // them. The input is named by its placeholder and by the
                    // group, and its own error sits under it.
                    <div>
                      <div className="flex items-center gap-2">
                        <Input
                          name={field.name}
                          type="url"
                          inputMode="url"
                          aria-label={t('profile.fieldLinks')}
                          aria-invalid={
                            field.state.meta.errors.length > 0 || undefined
                          }
                          placeholder={t('profile.fieldLinkPlaceholder')}
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={t('profile.linkRemove')}
                          title={t('profile.linkRemove')}
                          onClick={() => links.removeValue(index)}
                        >
                          <span aria-hidden>×</span>
                        </Button>
                      </div>
                      {field.state.meta.errors[0] && (
                        <p className="mt-1 text-xs text-destructive">
                          {field.state.meta.errors[0]}
                        </p>
                      )}
                    </div>
                  )}
                </form.Field>
              ))}

              {links.state.value.length < PROFILE_LINKS_MAX && (
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => links.pushValue('')}
                  >
                    {t('profile.linkAdd')}
                  </Button>
                </div>
              )}
            </div>
          )}
        </form.Field>

        {update.error && (
          <p role="alert" className="text-sm text-destructive">
            {apiErrorMessage(t, update.error)}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-foreground px-4 py-3">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" size="sm" disabled={update.isPending}>
          {update.isPending ? t('common.pending') : t('profile.editSubmit')}
        </Button>
      </div>
    </form>
  );
}
