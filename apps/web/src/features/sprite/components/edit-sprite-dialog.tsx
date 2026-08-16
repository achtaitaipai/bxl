import { useState } from 'react';
import { useForm } from '@tanstack/react-form';
import {
  Button,
  Dialog,
  DialogBackdrop,
  DialogCloseTrigger,
  DialogContent,
  DialogDescription,
  DialogPortal,
  DialogPositioner,
  DialogTitle,
  DialogTrigger,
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
};

/**
 * The whole of what an author may still change once their sprite is out there.
 *
 * A dialog rather than the studio, which is where « Modifier » used to lead: the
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
}: EditSpriteDialogProps) {
  const { t } = useTranslations();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={(details) => setOpen(details.open)}>
      <DialogTrigger asChild>
        {/* Named and sized like the link it replaces, and like the controls it
            sits between: what changed is where the gesture leads, not what the
            author is being offered. */}
        <Button variant="ghost" size="sm">
          {t('common.edit')}
        </Button>
      </DialogTrigger>
      <DialogPortal>
        <DialogBackdrop className="fixed inset-0 z-50 bg-foreground/50" />
        <DialogPositioner className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <DialogContent className="flex max-h-[85dvh] w-full max-w-lg flex-col border border-foreground bg-surface outline-none">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-foreground px-4 py-3">
              <DialogTitle className="font-mono text-label tracking-[0.16em] uppercase">
                {t('editSprite.title')}
              </DialogTitle>
              <DialogCloseTrigger
                aria-label={t('common.close')}
                className="cursor-pointer px-1 text-lg leading-none text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span aria-hidden>×</span>
              </DialogCloseTrigger>
            </div>

            {open && (
              <SpriteDetailsForm
                spriteId={spriteId}
                defaultValues={{ title, category }}
                onDone={() => setOpen(false)}
              />
            )}
          </DialogContent>
        </DialogPositioner>
      </DialogPortal>
    </Dialog>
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
          {update.isPending ? t('common.pending') : t('editSprite.submit')}
        </Button>
      </div>
    </form>
  );
}
