import type { TranslationKey } from '@repo/i18n';
import { PIXEL_COLOR_NAMES } from '@repo/ui';
import {
  type SpriteCategory,
  type SpriteSearchSort,
} from '@repo/contract/sprite';

/**
 * The wording key of each category. `Record<SpriteCategory, TranslationKey>` is
 * what keeps this in step with the contract: adding a category to
 * `SPRITE_CATEGORIES` without a key here fails the type-check.
 *
 * This map is the only category knowledge that is genuinely web-only — the
 * values, their order and the guard all come from `@repo/contract/sprite`. The
 * labels themselves live in `@repo/i18n`; components resolve them with their
 * own `t`, so they follow a locale change.
 */
export const CATEGORY_KEYS = {
  'travel-places': 'sprite.category.travel-places',
  people: 'sprite.category.people',
  'food-drink': 'sprite.category.food-drink',
  'animals-nature': 'sprite.category.animals-nature',
  objects: 'sprite.category.objects',
  symbols: 'sprite.category.symbols',
  tiles: 'sprite.category.tiles',
  abstract: 'sprite.category.abstract',
} satisfies Record<SpriteCategory, TranslationKey>;

/**
 * The wording key of each way the feed can be ordered — same arrangement as the
 * categories above, and the same guard: a sort added to `SPRITE_SEARCH_SORTS`
 * without a key here fails the type-check rather than rendering an empty option.
 */
export const SORT_KEYS = {
  match: 'home.sort.match',
  likes: 'home.sort.likes',
  recent: 'home.sort.recent',
  color: 'home.sort.color',
  random: 'home.sort.random',
} satisfies Record<SpriteSearchSort, TranslationKey>;

/**
 * The wording key of each palette colour, keyed by the English name `@repo/ui`
 * gives it.
 *
 * Keyed rather than ordered on purpose: `colorLabels` has to line up with
 * `PIXEL_PALETTE` index for index, and reading the order back out of
 * `PIXEL_COLOR_NAMES` is what makes that true by construction rather than by
 * counting. `Record<…, TranslationKey>` covers the other half — an eleventh
 * colour in the palette fails the type-check here rather than rendering a
 * swatch a screen reader cannot name.
 */
export const COLOR_LABEL_KEYS = {
  Black: 'sprite.color.black',
  White: 'sprite.color.white',
  Grey: 'sprite.color.grey',
  Blue: 'sprite.color.blue',
  Red: 'sprite.color.red',
  Yellow: 'sprite.color.yellow',
  Orange: 'sprite.color.orange',
  Green: 'sprite.color.green',
  Pink: 'sprite.color.pink',
  Brown: 'sprite.color.brown',
} satisfies Record<(typeof PIXEL_COLOR_NAMES)[number], TranslationKey>;
