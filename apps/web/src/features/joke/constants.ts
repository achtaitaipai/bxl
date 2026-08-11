import type { TranslationKey } from '@repo/i18n';
import { type JokeCategory } from '@repo/contract/joke';

/**
 * The wording key of each category. `Record<JokeCategory, TranslationKey>` is
 * what keeps this in step with the contract: adding a category to
 * `JOKE_CATEGORIES` without a key here fails the type-check.
 *
 * This map is the only category knowledge that is genuinely web-only — the
 * values, their order and the guard all come from `@repo/contract/joke`. The
 * labels themselves live in `@repo/i18n`; components resolve them with their
 * own `t`, so they follow a locale change.
 */
export const CATEGORY_KEYS = {
  'dad-joke': 'joke.category.dad-joke',
  carambar: 'joke.category.carambar',
  'humour-noir': 'joke.category.humour-noir',
  'jeu-de-mots': 'joke.category.jeu-de-mots',
  absurde: 'joke.category.absurde',
  autre: 'joke.category.autre',
} satisfies Record<JokeCategory, TranslationKey>;
