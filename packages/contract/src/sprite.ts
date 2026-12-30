import { z } from 'zod';
import { fold } from '#slug';

/**
 * The category vocabulary. It lives here rather than in `@repo/db` because it
 * is contract, not storage: `@repo/db` builds the column's check constraint
 * from this tuple, and the browser renders its filter bar from the very same one.
 */
export const SPRITE_CATEGORIES = [
  'travel-places',
  'people',
  'food-drink',
  'animals-nature',
  'objects',
  'symbols',
  'tiles',
  'abstract',
] as const;

export type SpriteCategory = (typeof SPRITE_CATEGORIES)[number];

export const TITLE_MIN_LENGTH = 2;

/**
 * A product decision, like `NAME_MAX_LENGTH` in `#profile` is: the title is
 * printed in the display face at the top of the fiche and again under every
 * tile in the feed, and one long enough to wrap those into paragraphs would
 * have arrived through a field that never said so. Thirty-two characters is a
 * name for a drawing, which is what this is — not a caption for it.
 */
export const TITLE_MAX_LENGTH = 32;

// Deliberately looser than the title it is derived from, and it stays there:
// slugs minted before the cap came down were folded from titles of up to 120
// characters, and the addresses handed out with them still have to open. New
// ones simply never reach it. Here rather than next to the derivation in
// `@repo/api`, because the public sprite page validates a slug on its way back
// in.
export const SLUG_MAX_LENGTH = 120;

/**
 * The drawing's encoding.
 *
 * `@repo/ui` owns the *behaviour* — encoding a pixel, filling a region, turning
 * a sprite a quarter clockwise — and it used to own the vocabulary below too,
 * which meant this file restated it and said so. It cannot be imported from
 * here: React would land in the resolution graph of `env → db → auth → api`,
 * which the dependency rules forbid, and `drizzle-kit generate` loads
 * `@repo/db`'s schema — and so this file — in plain Node.
 *
 * The palette moved down here instead, and the arrow now points the other way:
 * `pixel-editor/palette.ts` imports these two and re-exports them under the
 * names the editor has always used. This package depends on nothing but zod, so
 * it is importable from anywhere — which is what a server rendering a sprite
 * into a link preview needs, and what the browser needed all along.
 *
 * Nothing about the format is written twice any more, which is worth the arrow
 * having turned: `packages/e2e/tests/publish.spec.ts` used to be the only thing
 * standing between the editor and this schema disagreeing about what a sprite
 * is, and a test is a slower way to learn it than a compiler.
 */

/** The artboard's side. Ten colours and one digit per pixel are the other two
 * numbers the format rests on — see `PIXEL_PALETTE`. */
export const PIXEL_GRID_SIZE = 8;

export const PIXEL_LENGTH = PIXEL_GRID_SIZE * PIXEL_GRID_SIZE;

export const TRANSPARENT_PIXEL = '-';

/**
 * The ten colours, and the whole reason a pixel is one character: an index into
 * this array is a digit, and a palette that grew an eleventh entry would need a
 * second character per pixel and a migration of every row already stored.
 *
 * Order is the encoding, not a preference — `'0'` is this array's first entry
 * in every sprite ever published. Reordering it repaints the gallery.
 */
export const PIXEL_PALETTE = [
  '#212529',
  '#f8f9fa',
  '#ced4da',
  '#228be6',
  '#fa5252',
  '#fcc419',
  '#ff922b',
  '#40c057',
  '#f06595',
  '#a52f01',
] as const;

/**
 * The names, index-aligned with `PIXEL_PALETTE`. A swatch is a button with no
 * text, so this is the only thing a screen reader has to go on — and a hex
 * triplet read out digit by digit names nothing anyone can act on.
 *
 * English, and overridable through the editor's `colorLabels` prop, like every
 * other string it renders. Here rather than in `@repo/i18n` for that reason:
 * these are the default labels of a design-system component, not the app's
 * wording.
 */
export const PIXEL_COLOR_NAMES = [
  'Black',
  'White',
  'Grey',
  'Blue',
  'Red',
  'Yellow',
  'Orange',
  'Green',
  'Pink',
  'Brown',
] as const;

// One page, for both sides: the server default and the size the client asks for.
export const SPRITE_PAGE_SIZE = 20;

export const spriteCategoryInput = z.enum(SPRITE_CATEGORIES);

/**
 * The drawing, and the whole of what is asked of one.
 *
 * An untouched canvas is not refused: it is a drawing like any other, and
 * `sprite_pixels_unique` already settles how many of them the site can hold —
 * one, to whoever publishes it first. So the editor is not a required field,
 * and no form has to tell an author that an empty square is worth nothing.
 */
export const spritePixels = z
  // Length first, so a truncated drawing reads as the length problem it is
  // rather than as a stray character.
  .string()
  .length(PIXEL_LENGTH)
  // The transparent character, plus one digit per palette colour.
  .regex(/^[-0-9]+$/);

/**
 * The palette, in the order « by colour » walks it — the third restatement of
 * the encoding described above, and for the same reason: the column the sort
 * reads is generated from this tuple in `@repo/db`, which cannot import
 * `@repo/ui`.
 *
 * Values are the characters that encode each colour, so the tuple is the
 * ordering *and* what the SQL counts. The order is a rule rather than a taste:
 * the seven chromatic colours by hue — red, brown, orange, yellow, green, blue,
 * pink — then the three achromatic ones by lightness, white down to black.
 * Reading it against `PIXEL_PALETTE` is what catches a drift in the *order*;
 * `packages/api/tests/sprite-color.test.ts` catches the half a test can see, by
 * pinning the tuple as every palette character exactly once.
 */
export const SPRITE_COLOR_SPECTRUM = [
  '4', // red
  '9', // brown
  '6', // orange
  '5', // yellow
  '7', // green
  '3', // blue
  '8', // pink
  '1', // white
  '2', // grey
  '0', // black
] as const;

/**
 * How the feed is ordered. Contract for the same reason the categories are: the
 * browser builds its sort control from this tuple, and `@repo/api` maps each
 * value to the ordering key it paginates on.
 *
 * The default leads, because that is the option the control opens on.
 */
export const SPRITE_SORTS = ['recent', 'likes', 'color', 'random'] as const;

export type SpriteSort = (typeof SPRITE_SORTS)[number];

/**
 * What a request that says nothing about ordering gets — the newest drawings
 * first, so a sprite published today is seen before it has been liked at all.
 */
export const DEFAULT_SPRITE_SORT = 'recent' satisfies SpriteSort;

export const spriteSortInput = z.enum(SPRITE_SORTS);

/**
 * The seed « at random » shuffles with — the shuffle is a function of it, so
 * the same seed always yields the same order and the reader can scroll it, or
 * share it, without the rows moving under them. Drawn by whoever asks for that
 * sort; the bound is here because both sides need it, the browser to draw one
 * inside it and the server to refuse one outside.
 *
 * Upper bound one below the prime the server takes the shuffle modulo of, so
 * every legal seed is coprime with it and each one is a permutation of its own.
 */
export const SPRITE_SEED_MAX = 2_147_483_646;

export const spriteSeedInput = z.number().int().min(1).max(SPRITE_SEED_MAX);

/**
 * What the reader typed into the search field.
 *
 * Capped at the title's own length, because that is what it is compared
 * against: a query longer than any title could ever be is not a narrower
 * search, only a longer scan. No alphabet is imposed — the server folds the
 * query the same way it folded the titles before matching.
 */
export const SEARCH_MAX_LENGTH = TITLE_MAX_LENGTH;

/** One space between words and none around them: how many there are says nothing. */
export const normalizeSearch = (text: string) =>
  text.trim().replace(/\s+/g, ' ');

export const spriteSearchInput = z
  .string()
  .overwrite(normalizeSearch)
  .min(1)
  .max(SEARCH_MAX_LENGTH);

/**
 * What the search compares: a title, or a query, folded to one alphabet.
 *
 * One function for both sides is the whole point. SQLite's LIKE folds ASCII case
 * and nothing else, so « cafe » finds « Café » only once both have been through
 * `fold`. `@repo/api` stores this on every write that sets a title and applies
 * it to the query on the way in; the seed stores it like any other insert.
 *
 * No fallback, unlike a slug: a query that folds away to nothing has to stay
 * nothing. Capped at the slug's length rather than the title's, because a
 * folded title can outgrow the typed one (« œ » becomes two letters), and a key
 * cut short would lose the end of the name.
 */
export function searchKey(text: string): string {
  return fold(text, SLUG_MAX_LENGTH);
}

export const listSpritesInput = z.object({
  category: spriteCategoryInput.optional(),
  sort: spriteSortInput.default(DEFAULT_SPRITE_SORT),
  // Read by `random` alone, and optional even there: without one the feed still
  // comes back shuffled, only always the same way.
  seed: spriteSeedInput.optional(),
  limit: z.number().int().min(1).max(50).default(SPRITE_PAGE_SIZE),
  // Opaque `<key>|…` string rather than a structured cursor: this tRPC instance
  // has no transformer, so a `Date` field would arrive back as a string and lie
  // about its own type. What it holds is the ordering key of the sort it was
  // issued for — see `cursorFields` in `@repo/api`.
  cursor: z.string().optional(),
});

/**
 * What the line above the feed counts.
 *
 * Picked out of the list's own input rather than restated: it is the same feed,
 * asked how long it is instead of asked for its first page. Picking is what
 * keeps the two in step — a second filter added above has to be picked here or
 * deliberately left out, and either way it is a decision somebody makes rather
 * than a drift nothing catches.
 *
 * Neither the ordering nor the page is in it: how the rows are arranged, and how
 * many of them are handed over at a time, change nothing about how many there
 * are.
 */
export const countSpritesInput = listSpritesInput.pick({ category: true });

/**
 * The orderings a search can be read in: the feed's own, and the one only a
 * search has — how well each drawing answers it.
 */
export const SPRITE_SEARCH_SORTS = ['match', ...SPRITE_SORTS] as const;

export type SpriteSearchSort = (typeof SPRITE_SEARCH_SORTS)[number];

export const DEFAULT_SPRITE_SEARCH_SORT = 'match' satisfies SpriteSearchSort;

export const spriteSearchSortInput = z.enum(SPRITE_SEARCH_SORTS);

/**
 * A search of the gallery. A procedure of its own rather than one more filter on
 * the feed: it has an ordering the feed has not, and answers with more than a
 * page — how many there are, and what the query was understood as.
 */
export const searchSpritesInput = listSpritesInput.extend({
  q: spriteSearchInput,
  // Search for what was typed, spelling included. Set when the reader refuses
  // the correction they were offered.
  exact: z.boolean().default(false),
  sort: spriteSearchSortInput.default(DEFAULT_SPRITE_SEARCH_SORT),
});

/**
 * Whether a sprite is out in the world or set aside.
 *
 * A draft is not a lesser sprite, it is an invisible one: the feed skips it, the
 * search never matches it, and its address answers a 404 to everyone but its
 * author. Contract like the categories are — `@repo/db` defaults the column to
 * it, `@repo/api` filters on it, and the browser reads it to draw a badge.
 *
 * The two states are not symmetrical: a sprite goes from draft to published and
 * never back. Publishing is handing an address around, and nothing takes that
 * back — so the only thing that can be said about the status after the sprite
 * exists is `sprite.publish`, and `updateSpriteInput` below does not carry it.
 */
export const SPRITE_STATUSES = ['published', 'draft'] as const;

export type SpriteStatus = (typeof SPRITE_STATUSES)[number];

// Named rather than spelled out at each of the four sites that compare against
// them — one of which is a string inside SQL, where a typo would not be a type
// error but an index that matches nothing.
export const SPRITE_PUBLISHED = 'published' satisfies SpriteStatus;
export const SPRITE_DRAFT = 'draft' satisfies SpriteStatus;

export const spriteStatusInput = z.enum(SPRITE_STATUSES);

/**
 * The licence a sprite carries once it is out in the world.
 *
 * The one thing publishing means beyond « the feed can see it »: the author
 * waives what the law lets them waive, and anyone may then copy, alter and sell
 * the drawing without asking. Irrevocable, which is the same shape the status
 * above has — a sprite goes out and never comes back — so the two facts are
 * stamped by the same gesture and neither can be taken back by a later one.
 *
 * An SPDX identifier rather than « CC0 1.0 », because what it names is stored:
 * `@repo/db` keeps it on the row and `@repo/api` writes it at publication, and a
 * record has to stay readable by something other than this app's own wording.
 * The reading in prose is `terms.license.*` in `@repo/i18n`, and the deed itself
 * is at the address below — served by Creative Commons in the reader's own
 * language, so there is no localised URL to pick here.
 *
 * No sprite prints it any more: the fiche is one screen and the terms are the
 * same for every drawing on it, so they are said where they decide something —
 * `/terms`, and the confirmation an author presses to publish. The column
 * is still per-row, and for the reason it always was: it records this author's
 * release under the rule as it stood that day, not the rule.
 *
 * A draft is under no licence at all: it has been handed to nobody. That is why
 * the column is nullable rather than defaulted, and why nothing here is a
 * default — it is written by the two paths that publish, and by no other.
 */
export const SPRITE_LICENSE = 'CC0-1.0';

export const SPRITE_LICENSE_URL =
  'https://creativecommons.org/publicdomain/zero/1.0/';

// Named on its own because three things validate an id: the procedures,
// through the object below, the feed's cursor, which carries one as its last
// field, and the drawing a new sprite says it was started from.
export const spriteId = z.uuid();

export const spriteIdInput = z.object({ id: spriteId });

// Named on its own for the reason `spriteId` above is: two things validate a
// title, the form below and the address « start from this drawing » builds, which
// carries the parent's title over to the new artboard.
export const spriteTitle = z
  .string()
  .trim()
  .min(TITLE_MIN_LENGTH)
  .max(TITLE_MAX_LENGTH);

// No `slug` here, deliberately: it never arrives from a client. The server
// derives it from the title on create, and it is read-only from then on.
export const createSpriteInput = z.object({
  title: spriteTitle,
  pixels: spritePixels,
  category: spriteCategoryInput,
  // Publishing stays the default gesture: a caller that says nothing about the
  // status — every client written before this field existed — still publishes.
  status: spriteStatusInput.default(SPRITE_PUBLISHED),
  // Which sprite this one was started from — « start from this drawing » carries
  // it from the fiche to the editor and the editor sends it back. Optional
  // because most sprites start from an empty artboard, and a claim rather than
  // a fact: the server keeps it only if the id still names a sprite the author
  // could have started from. See `createSprite` in `@repo/api`.
  forkedFrom: spriteId.optional(),
});

// The address a sprite is reachable at. The alphabet is exactly what `slugify`
// in `@repo/api` produces, so anything the router's `$slug` segment picks up
// that could not have been derived is refused before it becomes a query.
export const spriteSlug = z
  .string()
  .min(1)
  .max(SLUG_MAX_LENGTH)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const spriteSlugInput = z.object({ slug: spriteSlug });

// Without the status: an edit is about the sprite, not about whether it is out
// there. Omitted rather than ignored, so « back to draft » is not a
// request the server has to refuse — it is one no client can phrase.
// `sprite.publish` is the one way the status ever moves, and it takes an id.
//
// And without the parentage, for the same shape of reason: what a drawing was
// started from is a fact about the moment it was made, like the slug derived
// from its first title. An edit that could move it would let an author claim a
// lineage after the fact, and would move a counter under someone else's fiche.
//
// The drawing is optional here rather than absent, because it is the one field
// whose fate depends on the row: a draft may be redrawn until the moment it goes
// out, and past that the pixels are what everyone has been shown, what the
// gallery holds unique, and what the licence was granted over — so they stop
// moving. Only the title and the category still do. The status is not in the
// input, so the server reads it off the row and refuses the drawing it cannot
// take; the browser leaves the field out for a sprite it knows is published.
export const updateSpriteInput = createSpriteInput
  .omit({ status: true, forkedFrom: true })
  .extend({ ...spriteIdInput.shape, pixels: spritePixels.optional() });

/**
 * One page of the two lists a fiche opens: who liked the sprite, and what was
 * drawn out of it.
 *
 * The same shape as `listSpritesInput`'s own pagination — one sprite's id, a
 * page size, and the opaque cursor the previous page ended on — because they
 * are paginated the same way, by a keyset over the ordering the list is read
 * in. Two exports rather than one shared object: they answer different
 * questions, and a limit or a filter added to one of them must not silently
 * appear on the other.
 */
const relationPage = {
  limit: z.number().int().min(1).max(50).default(SPRITE_PAGE_SIZE),
  cursor: z.string().optional(),
};

export const spriteLikersInput = spriteIdInput.extend(relationPage);

export const spriteForksInput = spriteIdInput.extend(relationPage);

export type ListSpritesInput = z.infer<typeof listSpritesInput>;
export type CountSpritesInput = z.infer<typeof countSpritesInput>;
export type SearchSpritesInput = z.infer<typeof searchSpritesInput>;
export type CreateSpriteInput = z.infer<typeof createSpriteInput>;
export type UpdateSpriteInput = z.infer<typeof updateSpriteInput>;
export type SpriteLikersInput = z.infer<typeof spriteLikersInput>;
export type SpriteForksInput = z.infer<typeof spriteForksInput>;
