import type { TranslationKey, TranslateFn } from '@repo/i18n';
import type { z } from 'zod';

/**
 * The wording for the rules zod has no issue code of its own for.
 *
 * A `.refine()` in `@repo/contract` marks itself with `params: { rule }` and
 * stops there — the schemas carry constraints, never messages. The name it
 * marks itself with is matched here, so an unnamed refinement still falls back
 * to the generic sentence rather than showing a key.
 */
const RULE_KEYS = {
  nameAddressable: 'common.nameAddressable',
} as const satisfies Record<string, TranslationKey>;

// The literal union rather than `TranslationKey`: `t()` reads a message's
// `{{placeholders}}` off the key it is given, and the whole union has some — so
// widening here would make every call below demand parameters.
type RuleKey = (typeof RULE_KEYS)[keyof typeof RULE_KEYS];

function ruleKey(issue: { params?: unknown }): RuleKey | undefined {
  const rule = (issue.params as { rule?: unknown } | undefined)?.rule;

  return typeof rule === 'string' && rule in RULE_KEYS
    ? RULE_KEYS[rule as keyof typeof RULE_KEYS]
    : undefined;
}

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
      case 'invalid_value':
        // A select sitting on its empty placeholder, which is how a form spells
        // "not answered yet" for a field whose values are a closed list. Any
        // other value fails this way too, but only a tampered form can send one.
        return issue.input === '' ? t('common.required') : t('common.invalid');
      case 'invalid_format':
        return issue.format === 'email'
          ? t('common.invalidEmail')
          : t('common.invalid');
      case 'custom': {
        const key = ruleKey(issue);

        return key ? t(key) : t('common.invalid');
      }
      default:
        return t('common.invalid');
    }
  };
}

/**
 * A zod path, spelled the way TanStack Form names its fields.
 *
 * The two disagree on arrays: zod hands back `['links', 0]`, and a field inside
 * an array is registered as `links[0]` — which is the name the errors below are
 * dispatched by, matched exactly. Joining on dots throughout would file the
 * issue under `links.0`, a field nothing is mounted at, and the form would fail
 * to submit showing nothing at all.
 */
function fieldPath(path: readonly PropertyKey[]): string {
  return path.reduce<string>((name, segment) => {
    if (typeof segment === 'number') return `${name}[${segment}]`;

    return name ? `${name}.${String(segment)}` : String(segment);
  }, '');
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
 * validators: { onSubmit: zodValidator(createSpriteInput, t) }
 * ```
 */
export function zodValidator(schema: z.ZodType, t: TranslateFn) {
  return ({ value }: { value: unknown }) => {
    const result = schema.safeParse(value, { error: zodErrorMap(t) });
    if (result.success) return null;

    const fields: Record<string, string> = {};
    let form: string | undefined;

    for (const issue of result.error.issues) {
      const path = fieldPath(issue.path);
      // First issue wins: `.min()` fires before `.max()` on the same field, and
      // showing the second one would be confusing.
      if (!path) form ??= issue.message;
      else fields[path] ??= issue.message;
    }

    return { form, fields };
  };
}
