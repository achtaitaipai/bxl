import { z } from 'zod';

/**
 * The category vocabulary. It lives here rather than in `@repo/db` because it
 * is contract, not storage: `@repo/db` builds the column's check constraint
 * from this tuple, and the browser renders its filter bar from the very same one.
 */
export const JOKE_CATEGORIES = [
  'dad-joke',
  'carambar',
  'humour-noir',
  'jeu-de-mots',
  'absurde',
  'autre',
] as const;

export type JokeCategory = (typeof JOKE_CATEGORIES)[number];

export const TITLE_MIN_LENGTH = 3;
export const TITLE_MAX_LENGTH = 120;
export const CONTENT_MIN_LENGTH = 3;
export const CONTENT_MAX_LENGTH = 2000;

// One page, for both sides: the server default and the size the client asks for.
export const JOKE_PAGE_SIZE = 20;

export const jokeCategoryInput = z.enum(JOKE_CATEGORIES);

export const listJokesInput = z.object({
  category: jokeCategoryInput.optional(),
  limit: z.number().int().min(1).max(50).default(JOKE_PAGE_SIZE),
  // Opaque `<likes>|<iso>|<uuid>` string rather than a structured cursor: this
  // tRPC instance has no transformer, so a `Date` field would arrive back as a
  // string and lie about its own type.
  cursor: z.string().optional(),
});

export const createJokeInput = z.object({
  title: z.string().trim().min(TITLE_MIN_LENGTH).max(TITLE_MAX_LENGTH),
  content: z.string().trim().min(CONTENT_MIN_LENGTH).max(CONTENT_MAX_LENGTH),
  category: jokeCategoryInput,
});

// Named on its own because two things validate an id: the procedures, through
// the object below, and the feed's cursor, which carries one as its last field.
export const jokeId = z.uuid();

export const jokeIdInput = z.object({ id: jokeId });

export const updateJokeInput = createJokeInput.extend(jokeIdInput.shape);

export type ListJokesInput = z.infer<typeof listJokesInput>;
export type CreateJokeInput = z.infer<typeof createJokeInput>;
export type UpdateJokeInput = z.infer<typeof updateJokeInput>;
