import { useMemo } from 'react';

import { spriteFromSeed } from '#components/pixel-editor/random-sprite';
import { SpriteView } from '#components/sprite-view';
import type { SpriteViewProps } from '#components/sprite-view';

export type AvatarViewProps = Omit<SpriteViewProps, 'value'> & {
  /**
   * The sprite its owner picked, or null for the one `seed` draws.
   *
   * Both halves rather than a resolved drawing: the server never computes the
   * generated one — the generator lives here, and the server may not import
   * `@repo/ui` — so it sends four bytes and this decides.
   */
  pixels: string | null;
  seed: number;
};

/**
 * Somebody's face, which in this app is always a sprite.
 *
 * Here rather than in the web app because two of its features draw one: the
 * profile page it belongs to, and the byline under every sprite in the gallery.
 * A component in the app would have to live in one of them, and one feature may
 * not read another's — see `apps/web/README.md`.
 *
 * No size of its own, like `SpriteView` under it: the parent sets a width and
 * the square follows. Square, too — not a circle. An avatar is a drawing
 * somebody made eight pixels across, and rounding it crops the corners.
 *
 * The generated drawing is memoised on the seed rather than recomputed per
 * render: a feed draws twenty cards and every card has a byline, and the
 * generator is two passes over sixty-four cells.
 */
export function AvatarView({ pixels, seed, ...props }: AvatarViewProps) {
  const value = useMemo(() => pixels ?? spriteFromSeed(seed), [pixels, seed]);

  return <SpriteView value={value} {...props} />;
}
