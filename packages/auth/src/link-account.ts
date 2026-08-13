import { db } from '@repo/db';
import { sprite, spriteLike } from '@repo/db/schema';
import { logger } from '@repo/logger';
import { and, eq, inArray, sql } from 'drizzle-orm';

/**
 * Moves everything a guest made onto the account they just opened.
 *
 * Business logic belongs in `@repo/api`, and this is the one piece that cannot
 * live there: `api` sits *above* `auth` in the dependency graph, and Better
 * Auth calls this from inside its own request. So it reaches for `@repo/db`
 * directly — the same two tables `features/sprite/service.ts` owns, under the
 * same invariant that file states: `sprite.likeCount` is a cache of the
 * `spriteLike` rows, and nothing may move one without the other.
 *
 * It runs *before* the plugin deletes the anonymous user, so whatever it leaves
 * pointing at the guest is what the `on delete cascade` takes — which is also
 * why the likes below are not simply left behind. A like row deleted by the
 * cascade decrements no counter, and the sprite it was on would keep ranking on
 * a like nobody holds.
 *
 * Nothing here is caught: a half-transferred account is worse than a sign-up
 * that failed loudly, and the transaction is what makes "half" impossible.
 *
 * That covers the one race there is. The guest's other tab can still write while
 * this runs — the reads below happen before the first write, so nothing holds
 * the SQLite write lock yet — but a like it inserts either lands in time to be
 * re-pointed with the rest, or lands on a sprite the new account already likes
 * and collides with the composite primary key, which fails the transaction whole.
 * Loud and complete, never a counter drifting from the rows it counts. See
 * `packages/auth/README.md` for what a failure leaves behind.
 */
export async function transferGuestContent({
  guestId,
  accountId,
}: {
  guestId: string;
  accountId: string;
}): Promise<void> {
  // Better Auth calls the hook before deciding whether the two are the same
  // user, and they can be. Without this the collision pass below would read
  // every like as a duplicate of itself and delete it.
  if (guestId === accountId) {
    return;
  }

  const moved = await db.transaction(async (tx) => {
    // Both sides liking the same sprite is two rows for what is about to be one
    // reader — and the composite primary key would refuse the second anyway.
    // Read and intersected here rather than joined: SQLite would need
    // `spriteLike` aliased against itself, and a guest holds a handful of likes.
    const guestLikes = await tx
      .select({ spriteId: spriteLike.spriteId })
      .from(spriteLike)
      .where(eq(spriteLike.userId, guestId));
    const ownLikes = await tx
      .select({ spriteId: spriteLike.spriteId })
      .from(spriteLike)
      .where(eq(spriteLike.userId, accountId));

    const alreadyLiked = new Set(ownLikes.map((row) => row.spriteId));
    const duplicated = guestLikes
      .map((row) => row.spriteId)
      .filter((id) => alreadyLiked.has(id));

    if (duplicated.length > 0) {
      await tx
        .delete(spriteLike)
        .where(
          and(
            eq(spriteLike.userId, guestId),
            inArray(spriteLike.spriteId, duplicated),
          ),
        );

      // The counter comes down with them: two rows counted two, one reader
      // counts one.
      await tx
        .update(sprite)
        .set({
          likeCount: sql`${sprite.likeCount} - 1`,
          // Restated for the reason `setSpriteLike` restates it — a like is not
          // an edit, and neither is inheriting one.
          updatedAt: sql`${sprite.updatedAt}`,
        })
        .where(inArray(sprite.id, duplicated));
    }

    // What is left has no counterpart on the new account, so re-pointing it
    // moves no counter.
    await tx
      .update(spriteLike)
      .set({ userId: accountId })
      .where(eq(spriteLike.userId, guestId));

    const sprites = await tx
      .update(sprite)
      .set({
        authorId: accountId,
        // Changing hands is not a retitle. The slug stays too — it is the
        // sprite's address, and every link already shared points at it.
        updatedAt: sql`${sprite.updatedAt}`,
      })
      .where(eq(sprite.authorId, guestId))
      .returning({ id: sprite.id });

    return {
      sprites: sprites.length,
      likes: guestLikes.length - duplicated.length,
      // Counted rather than silent: it is the only number here that means the
      // guest's row was dropped instead of moved.
      mergedLikes: duplicated.length,
    };
  });

  logger.info(
    { guestId, accountId, ...moved },
    'Guest content moved onto a new account',
  );
}
