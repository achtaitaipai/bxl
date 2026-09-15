import { useForm } from '@tanstack/react-form';
import {
  Button,
  DialogDescription,
  DialogShell,
  ErrorText,
  Field,
  Input,
  Select,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import {
  SPRITE_CATEGORIES,
  TITLE_MAX_LENGTH,
  type SpriteCategory,
} from '@repo/contract/sprite';

import { useUpdateSprite } from '#/features/sprite/api/update-sprite';
import { RandomTitleButton } from '#/features/sprite/components/random-title-button';
import { CATEGORY_KEYS } from '#/features/sprite/constants';
import {
  spriteDetailsInput,
  type SpriteDetailsValues,
} from '#/features/sprite/form';
import { apiErrorMessage } from '#/utils/api-error';
import { zodValidator } from '#/utils/form-validation';

type EditSpriteDialogProps = {
  spriteId: string;
  title: string;
  category: SpriteCategory;
  /**
   * Controlled, and mandatory: « Edit » is an item of the fiche's « ⋯ » now,
   * and Ark dismisses that menu on select — a dialog mounted inside it would be
   * torn down by the very click meant to open it. See `ReportDialog`, which
   * takes the same prop for the same reason.
   */
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * The whole of what an author may still change once their sprite is out there.
 *
 * A dialog rather than the studio, which is where « Edit » used to lead: the
 * studio is a screen built around an artboard, and past publication the artboard
 * has nothing to take — the drawing has been seen, holds its place in the
 * gallery, and was released under a licence nothing takes back. Sending the
 * author to a whole screen to retitle a sprite, past a drawing they cannot
 * touch, would be a page pretending to offer more than it does. Two fields is
 * two fields, and they open over the drawing they are about, which is on the
 * page behind. A draft still goes to the studio: there, everything is open.
 *
 * The same shape as `ProfileEditDialog`, and for the same reasons — the form is
 * mounted with the dialog, so reopening after a save shows what was saved.
 */
export function EditSpriteDialog({
  spriteId,
  title,
  category,
  open,
  onOpenChange,
}: EditSpriteDialogProps) {
  const { t } = useTranslations();

  return (
    <DialogShell
      open={open}
      onOpenChange={(details) => onOpenChange(details.open)}
      title={t('editSprite.title')}
      closeLabel={t('common.close')}
    >
      {open && (
        <SpriteDetailsForm
          spriteId={spriteId}
          defaultValues={{ title, category }}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogShell>
  );
}

function SpriteDetailsForm({
  spriteId,
  defaultValues,
  onDone,
}: {
  spriteId: string;
  defaultValues: SpriteDetailsValues;
  onDone: () => void;
}) {
  const { t } = useTranslations();
  const update = useUpdateSprite({ onSuccess: onDone });

  const form = useForm({
    defaultValues,
    // Cut out of the very object the procedure validates with — see
    // `spriteDetailsInput` — so the dialog cannot disagree with the server about
    // what it will accept.
    validators: { onSubmit: zodValidator(spriteDetailsInput, t) },
    // No `pixels` in what is sent, which is the whole rule this dialog exists
    // for: the field is optional in `updateSpriteInput` precisely so that an
    // edit past publication can leave it out, and the server refuses one that
    // carries it. Left out here rather than sent unchanged, so the two sides say
    // the same thing.
    onSubmit: ({ value }) => update.mutate({ id: spriteId, ...value }),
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
        {/* Why the drawing is not one of the fields, said where its absence is
            noticed. `DialogDescription`, so it is read out with the title
            rather than found later by someone tabbing through the form. */}
        <DialogDescription className="text-sm text-muted-foreground">
          {t('editSprite.finalDrawing')}
        </DialogDescription>

        <form.Field name="title">
          {(field) => (
            <Field
              label={t('sprite.form.title')}
              required
              error={field.state.meta.errors[0]}
              action={
                <RandomTitleButton
                  disabled={update.isPending}
                  onPick={field.handleChange}
                />
              }
            >
              <Input
                name={field.name}
                required
                maxLength={TITLE_MAX_LENGTH}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>

        <form.Field name="category">
          {(field) => (
            <Field
              // The Ark part that wires a `<select>`, rather than the `input`
              // this defaults to — see `Field`.
              as="select"
              label={t('sprite.form.category')}
              error={field.state.meta.errors[0]}
            >
              <Select
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                // The options come from `SPRITE_CATEGORIES`, so the value is one.
                onChange={(event) =>
                  field.handleChange(
                    event.target.value as SpriteDetailsValues['category'],
                  )
                }
              >
                {SPRITE_CATEGORIES.map((value) => (
                  <option key={value} value={value}>
                    {t(CATEGORY_KEYS[value])}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </form.Field>

        {update.error && (
          <ErrorText>{apiErrorMessage(t, update.error)}</ErrorText>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-foreground px-4 py-3">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" size="sm" disabled={update.isPending}>
          {update.isPending ? t('common.pending') : t('editSprite.submit')}
        </Button>
      </div>
    </form>
  );
}
