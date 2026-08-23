import { useForm } from '@tanstack/react-form';
import { AvatarView, Button, ErrorText, Field, Input } from '@repo/ui';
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
 * « This is you. » — a drawing, a name, and the address the two make.
 *
 * The account arrives with all three already minted: `randomName()` drew
 * « Cobalt Newt », `createProfile` drew a face nobody else has, and the handle
 * follows the name. This screen used to show none of it — a text input with a
 * name in it, under a sentence saying somebody had been called something,
 * without ever showing what. The drawing is the half of an account nobody
 * expects and the half nothing else will ever offer to change, and it was
 * arriving unseen.
 *
 * So the screen leads with it, laid out exactly as `ProfileHeader` lays out the
 * page this will be: the same square drawing, the same name beside it, the same
 * mono address under it. Not a decoration of the form but a *preview* of it —
 * the name reads off the field as it is typed, and the address under it is
 * re-derived from that name by `handleFromName`, which is the same function the
 * server will run on save. Somebody watching their address change under their
 * own typing has learned what the field does without a word about it.
 *
 * Which is why the field carries no hint any more: it used to print the address
 * under the input, and now the preview says it, larger and in the place it will
 * actually be read. One job per element.
 *
 * One field, where `ProfileEditDialog` has three. The bio and the links are not
 * missing by oversight: a brand-new account has nothing to say in either, and a
 * first screen that asks three questions is a first screen people leave. They
 * are still *sent* — read out of the profile the loader put in the cache and
 * written back untouched — because `updateProfileInput` is a whole-form write,
 * and a reader who comes back to this page later must not have their bio
 * cleared by a screen that never showed it to them.
 *
 * There is no button under the drawing, and that is deliberate. The face is
 * minted once and never redrawn — see `AVATAR_SEED_MAX` in
 * `@repo/contract/profile` — so an « another one please » here would be the one
 * place on the site contradicting it. Showing a thing is not offering to
 * change it.
 *
 * The name is refused here on the same rule and by the same schema as anywhere
 * else, including « that one is taken » — which is a sentence that can only be
 * said to somebody who typed a name, and is exactly why the account was given a
 * drawn one rather than one Google was asked for. See `resolveName` in
 * `@repo/auth`.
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
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-12">
      {/* The quiet heading, on the one screen whose subject is a picture. Where
          `/sign-in` spends its display face on the word « Sign in » — it has
          nothing else to be loud about — this page has the reader's own drawing
          arriving, and a poster line over it would be two things shouting. The
          mono label is the same one a profile wears over its counts. */}
      <h1 className="font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
        {t('welcome.title')}
      </h1>

      <form.Subscribe selector={(state) => state.values.name}>
        {(name) => (
          // `ProfileHeader`'s own composition, and deliberately not a component
          // shared with it: that one takes a `ProfileDetail` off the server and
          // this one reads a form field that has not been saved yet. What they
          // have in common is a layout, which is the cheapest thing to say
          // twice and the most expensive to make one screen own for both.
          <div className="mt-6 flex items-center gap-4 border-b border-border pb-8">
            {/* Guarded rather than defaulted. The loader awaited this profile,
                so it is here — and the fallback a default would need is a seed
                outside the range one is ever minted in, which would draw a face
                that looks minted all the same. On the one screen whose whole
                point is that the drawing is theirs, no drawing is the honest
                answer and a stranger's is not. */}
            {profile && (
              <AvatarView
                pixels={profile.avatar.pixels}
                seed={profile.avatar.seed}
                // Decorative: the name is right beside it, and the paragraph
                // below says what it is.
                label=""
                className="w-20 shrink-0 border border-border sm:w-24"
              />
            )}
            <div className="min-w-0">
              {/* Falls back to the saved name rather than to nothing: the field
                  is required, so an empty one is a state on its way somewhere
                  and not a name. A preview that collapsed to a blank line while
                  somebody cleared the input would read as having lost them. */}
              <p className="truncate text-2xl leading-tight font-bold sm:text-3xl">
                {name || profile?.name}
              </p>
              {/* Holds the account's own address until what has been typed is
                  a name at all: `handleFromName` refuses anything under three
                  letters or digits, which is every name halfway through being
                  typed. So for a keystroke or two the two lines describe
                  different names — the top one what is being written, this one
                  what the account still has. Freezing the name to match would
                  be worse: it is the line somebody is watching themselves
                  type. */}
              <p className="truncate font-mono text-sm text-muted-foreground">
                @{handleFromName(name) ?? handle}
              </p>
            </div>
          </div>
        )}
      </form.Subscribe>

      <p className="mt-8 text-sm text-muted-foreground">
        {t('welcome.description')}
      </p>

      <form
        className="mt-6 flex flex-col gap-5"
        // The fields are validated against the server's own schema and the
        // wording comes from the app, so the browser's built-in bubbles would
        // be a second, untranslated opinion.
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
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
                maxLength={NAME_MAX_LENGTH}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>

        {update.error && (
          <ErrorText boxed>{apiErrorMessage(t, update.error)}</ErrorText>
        )}

        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? t('common.pending') : t('welcome.submit')}
        </Button>
        <Button
          // Inside the <form>; without this it would submit it.
          type="button"
          variant="ghost"
          disabled={update.isPending}
          onClick={() => void onDone()}
        >
          {t('welcome.skip')}
        </Button>
      </form>
    </main>
  );
}
