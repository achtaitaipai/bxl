import { z } from 'zod';

/** The largest value an `int4` column holds — `like_count` is one. */
const INT4_MAX = 2_147_483_647;

/**
 * The like count a cursor carries, validated as it arrives: a string.
 *
 * Digits only, so an empty field cannot coerce to `0` and quietly ask for a
 * different page than the one the caller meant. Bounded, because
 * `Number.isInteger(1e30)` is true and the value would reach the WHERE clause,
 * where Postgres rejects it as out of range for `int4` — a 500 for what is
 * plainly a malformed request. The cursor's id is guarded the same way, by the
 * uuid schema the procedures share.
 *
 * Server-only, hence here rather than in `@repo/contract`: the browser treats a
 * cursor as opaque and never builds one.
 */
export const cursorLikeCount = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().max(INT4_MAX));
