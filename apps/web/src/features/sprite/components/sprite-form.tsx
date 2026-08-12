import type { ReactNode } from 'react';
import { useForm } from '@tanstack/react-form';
import {
  Button,
  createEmptySprite,
  Field,
  Input,
  PIXEL_COLOR_NAMES,
  PixelEditor,
  Select,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import {
  SPRITE_CATEGORIES,
  TITLE_MAX_LENGTH,
  createSpriteInput,
  type CreateSpriteInput,
} from '@repo/contract/sprite';

import { CATEGORY_KEYS, COLOR_LABEL_KEYS } from '#/features/sprite/constants';
import { zodValidator } from '#/utils/form-validation';

export type SpriteFormValues = CreateSpriteInput;

type SpriteFormProps = {
  /** Absent when creating; the loaded sprite when editing. */
  defaultValues?: SpriteFormValues;
  submitLabel: string;
  pending: boolean;
  /** Server-side failure for the whole form. */
  error: string | null;
  onSubmit: (values: SpriteFormValues) => void;
  /** Extra controls next to the submit button — « Annuler », « Supprimer »… */
  actions?: ReactNode;
};

/**
 * What the form starts on when nothing is handed to it. Exported because the
 * new-sprite route builds on it: a drawing copied from another sprite is this,
 * with its `pixels` replaced.
 */
export const EMPTY_SPRITE: SpriteFormValues = {
  title: '',
  // An untouched canvas, which `spritePixels` refuses — so the drawing is a
  // required field without the form having to say so twice.
  pixels: createEmptySprite(),
  category: SPRITE_CATEGORIES[0],
};

export function SpriteForm({
  defaultValues,
  submitLabel,
  pending,
  error,
  onSubmit,
  actions,
}: SpriteFormProps) {
  const { t } = useTranslations();

  const form = useForm({
    defaultValues: defaultValues ?? EMPTY_SPRITE,
    // The very schema the tRPC procedure validates with, so the round-trip is
    // spared rather than second-guessed. On submit only, as before — the field
    // does not turn red while it is still being typed into.
    validators: { onSubmit: zodValidator(createSpriteInput, t) },
    // `.trim()` is part of the schema, so parsing is also what applies it.
    onSubmit: ({ value }) => onSubmit(createSpriteInput.parse(value)),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="flex flex-col gap-5"
      noValidate
    >
      <form.Field name="title">
        {(field) => (
          <Field
            label={t('sprite.form.title')}
            required
            error={field.state.meta.errors[0]}
          >
            <Input
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              maxLength={TITLE_MAX_LENGTH}
              placeholder={t('sprite.form.titlePlaceholder')}
              required
            />
          </Field>
        )}
      </form.Field>

      <form.Field name="pixels">
        {(field) => (
          // `as="none"`, and no `required`: the editor is a `div` with
          // `role="grid"`, which neither takes the attributes Ark hands an
          // input nor is labelled by a `<label>`. It names itself through
          // `canvasLabel` instead.
          <Field
            label={t('sprite.form.pixels')}
            as="none"
            error={field.state.meta.errors[0]}
            hint={t('sprite.form.pixelsHint')}
          >
            <PixelEditor
              // The editor takes the width it is given, and the form column is
              // wide enough to blow one pixel up to eighty. Capped so the
              // palette and the submit button stay on the same screen as it.
              className="max-w-sm"
              value={field.state.value}
              onValueChange={field.handleChange}
              canvasLabel={t('sprite.form.canvas')}
              paletteLabel={t('sprite.form.palette')}
              clearLabel={t('sprite.form.clear')}
              gridLabel={t('sprite.form.grid')}
              fullscreenLabel={t('sprite.form.fullscreen')}
              transparentLabel={t('sprite.form.transparent')}
              cellLabel={({ row, column, color }) =>
                t('sprite.form.cell', { row, column, color })
              }
              // The order comes from the palette itself, so the labels cannot
              // drift out of step with the swatches they name.
              colorLabels={PIXEL_COLOR_NAMES.map((name) =>
                t(COLOR_LABEL_KEYS[name]),
              )}
            />
          </Field>
        )}
      </form.Field>

      <form.Field name="category">
        {(field) => (
          <Field
            label={t('sprite.form.category')}
            as="select"
            required
            error={field.state.meta.errors[0]}
          >
            <Select
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              // The options come from `SPRITE_CATEGORIES`, so the value is one.
              onChange={(event) =>
                field.handleChange(
                  event.target.value as SpriteFormValues['category'],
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

      {error && (
        <p
          role="alert"
          className="rounded-field border border-destructive px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? t('common.pending') : submitLabel}
        </Button>
        {actions}
      </div>
    </form>
  );
}
