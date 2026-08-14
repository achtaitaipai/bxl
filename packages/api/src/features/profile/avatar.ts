/**
 * What the browser needs to draw somebody's face.
 *
 * Its own module because two features build one: `features/profile` for the
 * page, and `features/sprite` for the byline under every drawing. A second
 * shaping of the same three columns is how the two would drift.
 *
 * Both halves travel, and that is the design. `pixels` is the sprite its owner
 * picked, or null; `seed` is what the generator draws from when they have not
 * picked one — and the generator lives in `@repo/ui`, which the server may not
 * import. So the server sends the seed and the browser draws it, which also
 * means an avatar costs 64 characters on the wire only when it is a real sprite.
 */
export type ProfileAvatar = {
  pixels: string | null;
  seed: number;
};

/**
 * The seed a profile that has none falls back to.
 *
 * Reachable only through the hole the left joins leave open — an account whose
 * profile row was never written. A constant rather than a random draw so that
 * such an account at least looks like itself on every page it appears on.
 */
const ORPHAN_SEED = 1;

export function toProfileAvatar(row: {
  avatarPixels: string | null;
  avatarSeed: number | null;
}): ProfileAvatar {
  return {
    pixels: row.avatarPixels,
    seed: row.avatarSeed ?? ORPHAN_SEED,
  };
}
