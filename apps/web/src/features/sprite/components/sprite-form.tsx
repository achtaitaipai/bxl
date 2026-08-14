import { useRef, type ReactNode } from 'react';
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

/**
 * The sprite as this form holds it — the status aside.
 *
 * Not a field: where the sprite goes is said by the button that was pressed,
 * and only the create screen has two answers to give. The schema keeps its
 * default, so a caller that submits these three values alone still publishes.
 */
const spriteFormInput = createSpriteInput.omit({ status: true });

export type SpriteFormValues = Omit<CreateSpriteInput, 'status'>;

/** The two ways out of a form that has two. */
const SECONDARY_SUBMIT = 'secondary';

type SpriteFormProps = {
  /** Absent when creating; the loaded sprite when editing. */
  defaultValues?: SpriteFormValues;
  submitLabel: string;
  /**
   * A second way to submit, beside the first — « Enregistrer » next to
   * « Publier » on the create screen, « Enregistrer et publier » next to
   * « Enregistrer » on the edit one.
   *
   * Two submits rather than a visibility field, because the two gestures do not
   * differ by a value the author sets and then confirms: they differ by what
   * pressing the button does, and a button already says that. Both validate the
   * same drawing, so neither can be a link out of the form.
   */
  secondarySubmit?: {
    label: string;
    onSubmit: (values: SpriteFormValues) => void;
  };
  pending: boolean;
  /** Server-side failure for the whole form. */
  error: string | null;
  onSubmit: (values: SpriteFormValues) => void;
  /** Extra controls next to the submit buttons — « Annuler », « Supprimer »… */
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
  secondarySubmit,
  pending,
  error,
  onSubmit,
  actions,
}: SpriteFormProps) {
  const { t } = useTranslations();

  // Which button submitted, read off the event that starts the submission and
  // consumed by the handler it starts — so there is no window in which it is
  // stale. A piece of state would rerender the form for something no field and
  // no label reads.
  const secondary = useRef(false);

  const form = useForm({
    defaultValues: defaultValues ?? EMPTY_SPRITE,
    // The very schema the tRPC procedure validates with, minus the status it
    // does not ask the author for — so the round-trip is spared rather than
    // second-guessed. On submit only, as before: the field does not turn red
    // while it is still being typed into.
    validators: { onSubmit: zodValidator(spriteFormInput, t) },
    // `.trim()` is part of the schema, so parsing is also what applies it.
    onSubmit: ({ value }) =>
      (secondary.current && secondarySubmit
        ? secondarySubmit.onSubmit
        : onSubmit)(spriteFormInput.parse(value)),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // The button that started this submission, which the browser hands over
        // rather than the form having to remember a click. `Enter` in a field
        // names the first submit button, so a keyboard submit is the primary
        // one — as it reads.
        const { submitter } = event.nativeEvent;
        secondary.current =
          submitter instanceof HTMLButtonElement &&
          submitter.value === SECONDARY_SUBMIT;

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
              // The full width of the form column, because this is the field
              // the screen exists for and it should not sit in a corner of it —
              // but never so wide that it stops fitting on the screen at all.
              //
              // Width is what height is bought with here: the artboard is
              // square, so the editor stands its own width plus the three decks
              // around it, and the app header takes its share off the top too.
              // Capping the width by what is left of the viewport height is
              // what keeps the palette on the same screen as the drawing it
              // paints, which is the whole point of the cap.
              //
              // The reserve is the deep end of that sum rather than the usual
              // one, because the decks are not a fixed height: under 30rem the
              // palette folds onto a second row, which is 100px the estimate
              // has to already contain — and a cap that lands just under 30rem
              // is exactly what a short, wide window asks for. Sized so the
              // editor fits whether the palette folds or not, at the price of
              // some width on a tall screen, where there is width to spare.
              //
              // With a floor under it, because the sum runs out before the
              // screen does: a window 400px tall would be handed a 70px
              // artboard, and an editor nobody can draw in is worse than one
              // that has to be scrolled to. Below 16rem the guarantee is not
              // reachable anyway — no 8×8 grid worth pressing fits in a window
              // that short — so the floor is where it stops being pursued.
              className="max-w-[max(16rem,calc(100dvh-20rem))]"
              value={field.state.value}
              onValueChange={field.handleChange}
              canvasLabel={t('sprite.form.canvas')}
              paletteLabel={t('sprite.form.palette')}
              clearLabel={t('sprite.form.clear')}
              gridLabel={t('sprite.form.grid')}
              fullscreenLabel={t('sprite.form.fullscreen')}
              transparentLabel={t('sprite.form.transparent')}
              toolsLabel={t('sprite.form.tools')}
              penLabel={t('sprite.form.pen')}
              fillLabel={t('sprite.form.fill')}
              moveLabel={t('sprite.form.move')}
              undoLabel={t('sprite.form.undo')}
              redoLabel={t('sprite.form.redo')}
              rotateLabel={t('sprite.form.rotate')}
              mirrorHorizontalLabel={t('sprite.form.mirrorHorizontal')}
              mirrorVerticalLabel={t('sprite.form.mirrorVertical')}
              randomLabel={t('sprite.form.random')}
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

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? t('common.pending') : submitLabel}
        </Button>
        {secondarySubmit && (
          // `value` is what the handler above reads back off the submitter. No
          // `name` with it: this is never posted, the form being submitted in
          // JavaScript.
          <Button
            type="submit"
            value={SECONDARY_SUBMIT}
            variant="outline"
            disabled={pending}
          >
            {secondarySubmit.label}
          </Button>
        )}
        {actions}
      </div>
    </form>
  );
}
