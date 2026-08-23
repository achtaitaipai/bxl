import { NOTIFICATION_LIKE } from '@repo/contract/notification';
import { db } from '@repo/db';
import { notification, report, sprite, spriteLike } from '@repo/db/schema';
import { logger } from '@repo/logger';
import { and, eq, inArray, or, sql } from 'drizzle-orm';

/**
 * Moves everything a guest made onto the account they just opened.
 *
 * Business logic belongs in `@repo/api`, and this is the one piece that cannot
 * live there: `api` sits *above* `auth` in the dependency graph, and Better
 * Auth calls this from inside its own request. So it reaches for `@repo/db`
 * directly — the same tables `features/sprite/service.ts` owns, under the same
 * invariant that file states: `sprite.likeCount` is a cache of the `spriteLike`
 * rows, and nothing may move one without the other.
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

    // The reports the guest filed, and the ones filed *about* them, both moved
    // for the reason the likes are: the cascade is about to take whatever still
    // points at the guest row. A report left behind would disappear from every
    // moderator's queue without a trace — the notifications announcing it go
    // with it — and what the reporter said would be gone before anyone read it.
    //
    // The collision pass first, and it is not optional. `report_sprite_reporter_unique`
    // and `report_user_reporter_unique` refuse a second row for the same
    // (target, reporter), so re-pointing onto an account that has already
    // reported the same thing does not merge the two — it fails the whole
    // transaction, and the reader is told their sign-up did not work, nowhere
    // near anything about reports.
    //
    // Read off this table rather than intersected in SQL, for the reason the
    // likes give: a guest holds a handful of these, and the alternative is
    // `report` aliased against itself twice.
    const guestReports = await tx
      .select({
        id: report.id,
        spriteId: report.spriteId,
        targetUserId: report.targetUserId,
      })
      .from(report)
      .where(eq(report.reporterId, guestId));

    const ownReports = await tx
      .select({
        spriteId: report.spriteId,
        targetUserId: report.targetUserId,
      })
      .from(report)
      .where(eq(report.reporterId, accountId));

    // One key for both targets — exactly one of the two is set on any row, and
    // the CHECK in `@repo/db` is what makes that true rather than assumed. The
    // prefix keeps a sprite id and an account id from ever colliding, which
    // they could: both are opaque strings from different alphabets.
    const targetKey = (row: {
      spriteId: string | null;
      targetUserId: string | null;
    }) => (row.spriteId ? `s:${row.spriteId}` : `u:${row.targetUserId}`);

    const alreadyReported = new Set(ownReports.map(targetKey));
    const duplicatedReports = guestReports
      .filter((row) => alreadyReported.has(targetKey(row)))
      .map((row) => row.id);

    if (duplicatedReports.length > 0) {
      // The notifications that announced them cascade away with the rows, which
      // is right: the moderator was told once, by the line that survives.
      await tx.delete(report).where(inArray(report.id, duplicatedReports));
    }

    await tx
      .update(report)
      .set({ reporterId: accountId })
      .where(eq(report.reporterId, guestId));

    // And the other direction: somebody reported the guest. A report about an
    // account is about the person, not about the row, so it follows them onto
    // the account they just opened — otherwise closing and reopening a guest
    // session would be a way to clear one's own record.
    //
    // The same collision, mirrored: two different people may have reported the
    // guest *and* the account, but only a single reporter reporting both
    // collides here.
    const aboutGuest = await tx
      .select({ id: report.id, reporterId: report.reporterId })
      .from(report)
      .where(eq(report.targetUserId, guestId));

    const aboutAccount = await tx
      .select({ reporterId: report.reporterId })
      .from(report)
      .where(eq(report.targetUserId, accountId));

    const reportedBy = new Set(aboutAccount.map((row) => row.reporterId));
    const duplicatedAbout = aboutGuest
      .filter((row) => reportedBy.has(row.reporterId))
      .map((row) => row.id);

    if (duplicatedAbout.length > 0) {
      await tx.delete(report).where(inArray(report.id, duplicatedAbout));
    }

    await tx
      .update(report)
      .set({ targetUserId: accountId })
      .where(eq(report.targetUserId, guestId));

    // A report the guest filed against the account they are becoming, or the
    // other way round, is now a report about oneself — which `reportSprite`
    // refuses outright and which no moderator can act on. Last, so both
    // re-pointings above have already happened.
    const selfReported = await tx
      .delete(report)
      .where(
        and(
          eq(report.reporterId, accountId),
          eq(report.targetUserId, accountId),
        ),
      )
      .returning({ id: report.id });

    // The notifications go with them, both ways round, and for the reason the
    // likes do: the cascade above is about to take everything still pointing at
    // the guest. What was announced *about* the guest's sprites belongs to
    // whoever owns those sprites now, and what the guest did to somebody else's
    // is still a thing that happened — the like itself has just been moved, so
    // dropping the line that announced it would leave the author a vote with no
    // notice of it.
    //
    // Two passes before the move, each removing a row the move could not
    // produce. First, anything that would end up addressed to its own actor:
    // the guest liked a sprite belonging to the account they are becoming, and
    // « you liked your own sprite » is not something this app writes.
    await tx
      .delete(notification)
      .where(
        or(
          and(
            eq(notification.actorId, guestId),
            eq(notification.recipientId, accountId),
          ),
          and(
            eq(notification.recipientId, guestId),
            eq(notification.actorId, accountId),
          ),
        ),
      );

    // Second, the collisions — the same shape as the duplicate likes above, and
    // against the same index. Read off this table rather than reused from
    // `duplicated`, because a notification outlives the like it announced: the
    // guest may hold a line for a sprite they have since unliked, and the
    // account may hold one for a sprite it no longer likes either.
    const ownNotified = await tx
      .select({ spriteId: notification.spriteId })
      .from(notification)
      .where(
        and(
          eq(notification.actorId, accountId),
          eq(notification.type, NOTIFICATION_LIKE),
        ),
      );

    // Narrowed rather than asserted: `notification.sprite_id` is nullable since
    // reports arrived, and a like's is never null — but the type cannot know
    // that, and a `!` here would be a claim this file is not the one that keeps
    // true. A null would name no sprite anyway, so dropping it changes nothing.
    const notifiedSprites = ownNotified
      .map((row) => row.spriteId)
      .filter((id): id is string => id !== null);

    if (notifiedSprites.length > 0) {
      await tx
        .delete(notification)
        .where(
          and(
            eq(notification.actorId, guestId),
            eq(notification.type, NOTIFICATION_LIKE),
            inArray(notification.spriteId, notifiedSprites),
          ),
        );
    }

    const notified = await tx
      .update(notification)
      .set({ actorId: accountId })
      .where(eq(notification.actorId, guestId))
      .returning({ id: notification.id });

    const addressed = await tx
      .update(notification)
      .set({ recipientId: accountId })
      .where(eq(notification.recipientId, guestId))
      .returning({ id: notification.id });

    return {
      sprites: sprites.length,
      likes: guestLikes.length - duplicated.length,
      // Counted rather than silent: it is the only number here that means the
      // guest's row was dropped instead of moved.
      mergedLikes: duplicated.length,
      notifications: notified.length + addressed.length,
      reportsFiled: guestReports.length - duplicatedReports.length,
      reportsAbout: aboutGuest.length - duplicatedAbout.length,
      // Same reason as `mergedLikes`: these are the rows that were dropped
      // rather than moved, and the only way to notice is to count them.
      droppedReports:
        duplicatedReports.length + duplicatedAbout.length + selfReported.length,
    };
  });

  logger.info(
    { guestId, accountId, ...moved },
    'Guest content moved onto a new account',
  );
}
