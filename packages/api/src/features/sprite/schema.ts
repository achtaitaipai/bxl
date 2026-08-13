import { z } from 'zod';
import { SPRITE_COLOR_SPECTRUM } from '@repo/contract/sprite';

/** More likes than a sprite will ever have, and comfortably inside a safe integer. */
const LIKE_COUNT_MAX = 2_147_483_647;

/**
 * The like count a cursor carries, validated as it arrives: a string.
 *
 * Digits only, so an empty field cannot coerce to `0` and quietly ask for a
 * different page than the one the caller meant. Bounded, because
 * `Number.isInteger(1e30)` is true and the value would otherwise reach the
 * WHERE clause, where SQLite compares it as a float against an integer column
 * and answers something nobody meant. Nothing downstream rejects it for us —
 * SQLite stores whatever it is handed — so the bound has to be here. The
 * cursor's id is guarded the same way, by the uuid schema the procedures share.
 *
 * Server-only, hence here rather than in `@repo/contract`: the browser treats a
 * cursor as opaque and never builds one.
 */
export const cursorLikeCount = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().max(LIKE_COUNT_MAX));

/**
 * A prime comfortably above any row count this will ever hold — 2³¹ − 1. The
 * shuffle « au hasard » orders by is taken modulo it, so it is at once the
 * arithmetic the service does and the bound a cursor cut from that shuffle has
 * to fall inside — which is why it sits here, beside the schema that enforces
 * it, rather than beside the expression that produces it. `@repo/contract`
 * bounds a seed one below it, so no seed is a multiple of it.
 */
export const SHUFFLE_MODULUS = 2_147_483_647;

/** The shuffle key a cursor carries, guarded exactly as the like count above. */
export const cursorShuffleKey = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().max(SHUFFLE_MODULUS));

/**
 * What marks the colour rank in a cursor, and the one field of any key that is
 * written with a marker at all.
 *
 * « Par couleur » and « populaires » lead their key with the same shape — a
 * small integer, then a date, then an id — so a cursor cut from either would
 * read perfectly as the other's: a like count of 5 is also a legal colour rank.
 * The reader would then be handed a page cut from the wrong place rather than
 * told the cursor is not for this feed. The marker is what keeps a cursor good
 * for exactly the sort that issued it, which is what the pairwise test in
 * `sprite-list.test.ts` states.
 */
export const COLOR_CURSOR_PREFIX = 'c';

/**
 * The colour rank a cursor carries, guarded as the two above are — and bounded
 * by the spectrum itself, one rank per colour.
 */
export const cursorColorKey = z
  .string()
  .regex(new RegExp(`^${COLOR_CURSOR_PREFIX}\\d+$`))
  .transform((raw) => Number(raw.slice(COLOR_CURSOR_PREFIX.length)))
  .pipe(z.number().max(SPRITE_COLOR_SPECTRUM.length - 1));
