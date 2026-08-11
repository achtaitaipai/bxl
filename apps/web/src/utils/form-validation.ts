import type { TranslateFn } from '@repo/i18n';
import type { z } from 'zod';

/**
 * Turns zod's issues into wording from `@repo/i18n`.
 *
 * The schemas in `@repo/contract` carry constraints, never messages: the locale
 * is switchable at runtime, so a string baked into a schema would freeze on
 * whichever locale was active when the module was evaluated. Building the map
 * from the caller's own `t` keeps the messages following a locale change, which
 * is also why it is passed per parse rather than installed globally.
 */
export function zodErrorMap(t: TranslateFn): z.core.$ZodErrorMap {
  return (issue) => {
    switch (issue.code) {
      case 'too_small': {
        const minimum = Number(issue.minimum);
        // `.min(1)` is how a schema spells "required"; saying "at least 1
        // character" instead would be technically true and useless.
        return minimum <= 1
          ? t('common.required')
          : t('common.minLength', { count: minimum });
      }
      case 'too_big':
        return t('common.maxLength', { count: Number(issue.maximum) });
      case 'invalid_format':
        return issue.format === 'email'
          ? t('common.invalidEmail')
          : t('common.invalid');
      default:
        return t('common.invalid');
    }
  };
}

/**
 * A TanStack Form validator backed by a `@repo/contract` schema — the same object
 * the tRPC procedure validates with, so the browser cannot disagree with the
 * server about what it will accept.
 *
 * Declared at form level rather than per field: one schema validates the whole
 * object, and the issues are dispatched back to the fields they came from.
 *
 * ```ts
 * validators: { onSubmit: zodValidator(createJokeInput, t) }
 * ```
 */
export function zodValidator(schema: z.ZodType, t: TranslateFn) {
  return ({ value }: { value: unknown }) => {
    const result = schema.safeParse(value, { error: zodErrorMap(t) });
    if (result.success) return null;

    const fields: Record<string, string> = {};
    let form: string | undefined;

    for (const issue of result.error.issues) {
      const path = issue.path.join('.');
      // First issue wins: `.min()` fires before `.max()` on the same field, and
      // showing the second one would be confusing.
      if (!path) form ??= issue.message;
      else fields[path] ??= issue.message;
    }

    return { form, fields };
  };
}
