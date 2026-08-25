import type { TranslateFn } from '@repo/i18n';
import { getSpriteBySlug } from '#features/sprite/service';

/*
 * What a crawler is told about one sprite.
 *
 * Here rather than in `apps/server` because it is a read and a rule about who
 * may see what, which is this package's half; the document it ends up in, and
 * the headers around it, are the transport's. See `apps/server/src/preview.ts`.
 */

/** The facts a link preview is built from, and nothing else. */
export type SpritePreview = {
  title: string;
  /** The byline, or `null` for a drawing this gallery inherited. */
  authorName: string | null;
  /** The sixty-four characters, for the picture. */
  pixels: string;
};

/**
 * One sprite, as an unfurler may see it.
 *
 * The reader is hardcoded to a visitor with no session, and that is the whole
 * safety argument rather than a shortcut: an unfurler is never the author and
 * never a moderator, so `getSpriteBySlug` answers it the way it answers a
 * stranger. A draft is its author's alone and raises `NOT_FOUND` here; so does
 * a banned drawing, and one whose author has been closed. No cookie is read on
 * the way in, so there is no session for a crafted request to borrow either.
 *
 * Reusing that query rather than writing a leaner one is deliberate. It costs a
 * few joins nothing here reads, and it buys the one property that matters: the
 * day the rule about who may open an address changes, it changes for the
 * preview at the same commit. A second query is a second answer waiting to
 * disagree with the first.
 */
export async function getSpritePreview({
  slug,
  t,
}: {
  slug: string;
  t: TranslateFn;
}): Promise<SpritePreview> {
  const sprite = await getSpriteBySlug({
    slug,
    reader: { isModerator: false },
    t,
  });

  return {
    title: sprite.title,
    authorName: sprite.author?.name ?? null,
    pixels: sprite.pixels,
  };
}
