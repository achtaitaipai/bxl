/**
 * The three things the old schema and this one disagree about: what a category
 * is called, how long a title may be, and what a sprite's address is.
 *
 * Kept apart from `index.ts` because they are rules rather than steps — each one
 * is a decision about the old data that somebody may want to argue with, and
 * none of them touches a database.
 */
import {
  SPRITE_CATEGORIES,
  SLUG_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  type SpriteCategory,
} from '@repo/contract/sprite';
import { fold } from '@repo/contract/slug';

/**
 * The old category names, as they are spelled in the old `categories` table,
 * against the vocabulary of `@repo/contract`.
 *
 * By name and not by id: the ids are that installation's own, and a second dump
 * from a second deployment would number them differently while calling the
 * categories the same thing.
 *
 * Seven of the eight. `abstract` is this version's own addition and no old
 * drawing claims it — which is the point of listing them out rather than
 * folding the name into a slug and hoping: `Food & Drink` folds to `food-drink`
 * by luck, and `Animals & Nature` to `animals-nature` by the same luck, but a
 * name the old gallery adds tomorrow would fold to a category this one does not
 * have and land as a CHECK violation halfway through the insert.
 */
const CATEGORY_BY_LEGACY_NAME: Record<string, SpriteCategory> = {
  'Travel & Places': 'travel-places',
  People: 'people',
  'Food & Drink': 'food-drink',
  'Animals & Nature': 'animals-nature',
  Objects: 'objects',
  Symbols: 'symbols',
  Tiles: 'tiles',
};

/** The category a legacy name maps to, or `null` for one nothing here knows. */
export function categoryFor(legacyName: string): SpriteCategory | null {
  return CATEGORY_BY_LEGACY_NAME[legacyName] ?? null;
}

/**
 * Asserts that the table above still covers the vocabulary it maps *into*.
 *
 * Cheap, and it earns its keep on the day somebody renames a category in
 * `@repo/contract`: the type above would still compile against a stale value if
 * the tuple gained one, but not if it lost one — and a value that is no longer a
 * category is the failure that would otherwise reach SQLite as a CHECK
 * violation on row four hundred.
 */
export function assertCategoriesKnown(): void {
  const unknown = Object.values(CATEGORY_BY_LEGACY_NAME).filter(
    (category) => !SPRITE_CATEGORIES.includes(category),
  );

  if (unknown.length > 0) {
    throw new Error(
      `The legacy category map points at categories @repo/contract no longer has: ${unknown.join(', ')}.`,
    );
  }
}

/**
 * A legacy title, cut down to what this version's form would accept.
 *
 * The old field had no cap, and nine of the drawings show it — two sentences
 * long enough to wrap the fiche's display face into a paragraph, and seven of
 * two characters. Only the long ones are touched: a title of two characters is
 * a name somebody chose, and « WC » padded to three would be this script
 * inventing a letter. What it costs is that those seven cannot be retitled
 * through the form without being lengthened first, which is a thing their author
 * would be doing anyway — and there is no author here to do it.
 *
 * The cut lands on a word boundary when there is one inside the cap, because a
 * title severed mid-word reads as data loss where a shorter one reads as a
 * title. `-` and `,` left dangling by that cut go with it.
 */
export function normalizeTitle(title: string): string {
  // Collapsed first: the old field holds what was typed into it, newlines
  // included, and « the last space inside 32 characters » is not a useful
  // question to ask of a string with a tab in it.
  const collapsed = title.replace(/\s+/g, ' ').trim();

  if (collapsed.length <= TITLE_MAX_LENGTH) return collapsed;

  const cut = collapsed.slice(0, TITLE_MAX_LENGTH);
  const lastSpace = cut.lastIndexOf(' ');

  // No space at all inside the cap means one very long word, and there is
  // nothing to do but cut it — a title has to fit.
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(
    /[\s,;:.\-–—]+$/u,
    '',
  );
}

/**
 * The address a title gets here, restating `slugify` in `@repo/api`.
 *
 * Restated rather than imported, and the reason is the dependency rules:
 * `@repo/api` exports values through `#root` alone and its public entry is
 * type-only by design, so reaching into its sprite service from a leaf script
 * is not something the exports map allows. What is actually shared is the part
 * that matters — `fold`, from `@repo/contract/slug`, which is the alphabet both
 * versions of the rule agree on. The fallback is the whole of the rest.
 */
const FALLBACK_SLUG = 'sprite';

function slugify(title: string): string {
  return fold(title, SLUG_MAX_LENGTH) || FALLBACK_SLUG;
}

/**
 * Hands out an address per title, avoiding everything already taken.
 *
 * `claimSlug` in `@repo/api` asks the database once per title, inside the
 * transaction that then writes the row. This does it against a set held in
 * memory instead, and the difference is deliberate: six hundred titles would be
 * six hundred round trips for a scan whose answer barely changes, and the set
 * has to hold the slugs *this run* is about to mint anyway — two old titles that
 * fold to one address collide with each other long before they collide with
 * anything in the table.
 *
 * The set is mutated, which is what makes the second call see the first one's
 * answer. The caller seeds it with what the table already holds.
 */
export function claimSlug(taken: Set<string>, title: string): string {
  const base = slugify(title);

  let slug = base;
  // `chateau-fort` is not a numbered sibling of `chateau`, so the suffix counts
  // from two whatever else is in the set — exactly as `claimSlug` does.
  let next = 2;
  while (taken.has(slug)) {
    slug = `${base}-${next}`;
    next += 1;
  }

  taken.add(slug);

  return slug;
}
