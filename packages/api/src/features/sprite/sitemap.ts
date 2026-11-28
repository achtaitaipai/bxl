import { db } from '@repo/db';
import { sprite, user } from '@repo/db/schema';
import { SPRITE_PUBLISHED } from '@repo/contract/sprite';
import { and, desc, eq } from 'drizzle-orm';
import { readableSprites } from '#features/sprite/visibility';

/*
 * What a search engine is told exists.
 *
 * Here rather than in `apps/server` for the reason `preview.ts` gives: which
 * addresses a stranger may open is a rule, and the rule is this package's. The
 * XML around the list is the transport's — see `apps/server/src/crawl.ts`.
 */

/** One address, and when what is at it last changed. */
export type SitemapSprite = {
  slug: string;
  updatedAt: Date;
};

/**
 * The protocol's own ceiling for one file, less the one line the transport
 * adds for the home page.
 *
 * Past it the answer is a sitemap index over several files, which is a second
 * route and a paging scheme nobody needs yet. Until then the limit keeps the
 * file valid rather than complete: the newest drawings are the ones listed, and
 * a crawler reaches the rest the way it reaches anything — by following links.
 */
export const SITEMAP_SPRITE_LIMIT = 49_999;

/**
 * Every sprite a visitor with no session may open, newest first.
 *
 * The reader is hardcoded to a stranger, as it is for the link preview and for
 * the same reason: a crawler is never the author and never a moderator. So a
 * draft is absent, a banned drawing is absent, and so is everything a closed
 * account drew — an address listed here and answered with a 404 is an address
 * a search engine learns to distrust the whole file over.
 *
 * `user` is joined for nothing it selects: `readableSprites` reads
 * `user.banned_at`, and says so. Left, because a drawing the gallery inherited
 * has no author and is still a page.
 */
export function listSitemapSprites(): Promise<SitemapSprite[]> {
  return db
    .select({ slug: sprite.slug, updatedAt: sprite.updatedAt })
    .from(sprite)
    .leftJoin(user, eq(sprite.authorId, user.id))
    .where(
      and(
        eq(sprite.status, SPRITE_PUBLISHED),
        readableSprites({ isModerator: false }),
      ),
    )
    .orderBy(desc(sprite.createdAt), desc(sprite.id))
    .limit(SITEMAP_SPRITE_LIMIT);
}
