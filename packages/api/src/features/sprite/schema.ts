import { z } from 'zod';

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
