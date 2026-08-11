import type { ReactNode } from 'react';
import { useForm } from '@tanstack/react-form';
import { Button, Field, Input, Select, Textarea } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import {
  CONTENT_MAX_LENGTH,
  JOKE_CATEGORIES,
  TITLE_MAX_LENGTH,
  createJokeInput,
  type CreateJokeInput,
} from '@repo/contract/joke';

import { CATEGORY_KEYS } from '#/features/joke/constants';
import { zodValidator } from '#/utils/form-validation';

export type JokeFormValues = CreateJokeInput;

type JokeFormProps = {
  /** Absent when creating; the loaded joke when editing. */
  defaultValues?: JokeFormValues;
  submitLabel: string;
  pending: boolean;
  /** Server-side failure for the whole form. */
  error: string | null;
  onSubmit: (values: JokeFormValues) => void;
  /** Extra controls next to the submit button — « Annuler », « Supprimer »… */
  actions?: ReactNode;
};

const EMPTY_JOKE: JokeFormValues = {
  title: '',
  content: '',
  category: JOKE_CATEGORIES[0],
};

export function JokeForm({
  defaultValues,
  submitLabel,
  pending,
  error,
  onSubmit,
  actions,
}: JokeFormProps) {
  const { t } = useTranslations();

  const form = useForm({
    defaultValues: defaultValues ?? EMPTY_JOKE,
    // The very schema the tRPC procedure validates with, so the round-trip is
    // spared rather than second-guessed. On submit only, as before — the field
    // does not turn red while it is still being typed into.
    validators: { onSubmit: zodValidator(createJokeInput, t) },
    // `.trim()` is part of the schema, so parsing is also what applies it.
    onSubmit: ({ value }) => onSubmit(createJokeInput.parse(value)),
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
            label={t('joke.form.title')}
            required
            error={field.state.meta.errors[0]}
          >
            <Input
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              maxLength={TITLE_MAX_LENGTH}
              placeholder={t('joke.form.titlePlaceholder')}
              required
            />
          </Field>
        )}
      </form.Field>

      <form.Field name="content">
        {(field) => (
          <Field
            label={t('joke.form.content')}
            as="textarea"
            required
            error={field.state.meta.errors[0]}
            hint={t('joke.form.contentHint')}
          >
            <Textarea
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              maxLength={CONTENT_MAX_LENGTH}
              rows={5}
              placeholder={t('joke.form.contentPlaceholder')}
              required
            />
          </Field>
        )}
      </form.Field>

      <form.Field name="category">
        {(field) => (
          <Field
            label={t('joke.form.category')}
            as="select"
            required
            error={field.state.meta.errors[0]}
          >
            <Select
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              // The options come from `JOKE_CATEGORIES`, so the value is one.
              onChange={(event) =>
                field.handleChange(
                  event.target.value as JokeFormValues['category'],
                )
              }
            >
              {JOKE_CATEGORIES.map((value) => (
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
