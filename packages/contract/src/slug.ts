/**
 * Folding a piece of prose down to an address.
 *
 * It sits here rather than beside either of its callers because there are now
 * two of them and they are on opposite sides of the dependency graph: a sprite
 * title becomes a slug in `@repo/api`, and a display name becomes a handle in
 * `@repo/auth`, which is below it. `@repo/contract` is a leaf, so both can read
 * the same function — and the two alphabets stay one alphabet, which is what
 * makes « Château » and « chateau » the same address whichever door it entered
 * by.
 */

/**
 * A string reduced to `[a-z0-9-]` — lowercase, unaccented, ASCII.
 *
 * Kept separate from any fallback: a search query that reduces to nothing has to
 * stay nothing, where an address has to be something. The callers that need a
 * non-empty answer supply their own default.
 *
 * `maxLength` is a parameter rather than a constant because a slug and a handle
 * are read in different places and cap at different lengths — the truncation has
 * to happen inside, though, since it can land in the middle of a separator.
 */
export function fold(text: string, maxLength: number): string {
  return (
    text
      // Neither ligature decomposes under NFD, and a title is whatever its author
      // typed: « cœur » has to become « coeur » rather than « c-ur ».
      .replace(/œ/g, 'oe')
      .replace(/æ/g, 'ae')
      // NFD splits an accented letter into its base plus a combining mark, and
      // `Mn` — nonspacing mark — is exactly what that split produces. « château »
      // becomes « chateau ».
      .normalize('NFD')
      .replace(/\p{Mn}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, maxLength)
      // The truncation above can land in the middle of a separator.
      .replace(/-+$/g, '')
  );
}
