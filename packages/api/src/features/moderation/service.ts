import { db } from '@repo/db';
import { session, sprite, user, userProfile } from '@repo/db/schema';
import type { TranslateFn } from '@repo/i18n';
import { USER_ROLE_MODERATOR } from '@repo/contract/moderation';
import { TRPCError } from '@trpc/server';
import { eq, sql } from 'drizzle-orm';

/**
 * Taking things out of the world, and putting them back.
 *
 * The whole of what a moderator can do, and it is deliberately two verbs over
 * two nouns and nothing else. There is no queue to work through and no register
 * of who did what: a moderator reaches a drawing the way any reader does — by
 * its address — and what the ban leaves behind is a date. `@repo/db`'s comment
 * on `sprite.banned_at` says why that is the whole record.
 *
 * The rule these writes are read back through lives next door, in
 * `features/sprite/visibility.ts`. Nothing here decides who sees what; it only
 * decides what is true.
 */

/**
 * A ban is not an edit.
 *
 * `sprite.updated_at` carries `$onUpdate`, so any UPDATE moves it unless the
 * column is written explicitly — and `updated_at` is what says the author has
 * been at work. A moderator has not; restating the column is what keeps the
 * author's own record of their drawing intact through a ban and back out of it.
 *
 * The same call `setSpriteLike` makes about a like, and for the same reason.
 */
const UNTOUCHED_UPDATED_AT = sql`${sprite.updatedAt}`;

/**
 * Takes a drawing out of the gallery, or gives it back.
 *
 * Idempotent in both directions, and two procedures rather than one toggle for
 * the reason `sprite.like` gives: the caller already knows which way they are
 * going, and a retried request must not flip the state back under them.
 *
 * The row is not deleted and its `status` does not move — which is what keeps
 * `sprite_pixels_unique` holding the drawing, so « ban it, redraw it » is not a
 * way round this. See `@repo/db`'s comment on the column.
 */
export async function setSpriteBan({
  id,
  banned,
  t,
}: {
  id: string;
  banned: boolean;
  t: TranslateFn;
}) {
  const [row] = await db
    .update(sprite)
    .set({
      bannedAt: banned ? new Date() : null,
      updatedAt: UNTOUCHED_UPDATED_AT,
    })
    .where(eq(sprite.id, id))
    .returning({ id: sprite.id, bannedAt: sprite.bannedAt });

  // The same `NOT_FOUND` an author gets for an id naming nothing. A moderator
  // reached this from the page, so in practice it answers a sprite deleted
  // between the page loading and the button being pressed.
  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.sprite.notFound'),
    });
  }

  return { id: row.id, banned: row.bannedAt !== null };
}

/**
 * Closes an account, or opens it again.
 *
 * Three things at once, and the second is what makes it a closure rather than a
 * label: everything the account drew stops being readable — that falls out of
 * the read rule and costs no write — and every session it holds is deleted, so
 * the browser it is sitting in stops being signed in. The third is
 * `@repo/auth`, which refuses to make it a new one.
 *
 * By handle rather than by id, because a handle is what the page the moderator
 * is on is addressed by, and an id is not on that page at all.
 */
export async function setUserBan({
  handle,
  banned,
  moderatorId,
  t,
}: {
  handle: string;
  banned: boolean;
  /** Who is asking, for the two refusals below. */
  moderatorId: string;
  t: TranslateFn;
}) {
  return db.transaction(async (tx) => {
    const [target] = await tx
      .select({ id: user.id, role: user.role })
      .from(userProfile)
      .innerJoin(user, eq(userProfile.userId, user.id))
      .where(eq(userProfile.handle, handle))
      .limit(1);

    if (!target) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: t('error.profile.notFound'),
      });
    }

    // Two refusals, and both are about the door staying open. A moderator who
    // can close another moderator's account can close every one of them, and
    // the only way back in is somebody at a terminal running `pnpm moderator`
    // — which is a person, at night, with the database. Banning oneself is the
    // same accident with one fewer step.
    //
    // Stated as a refusal rather than left to good sense: it costs one
    // comparison, and the mistake it prevents is not recoverable from inside
    // the app.
    if (
      banned &&
      (target.id === moderatorId || target.role === USER_ROLE_MODERATOR)
    ) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: t('error.moderation.moderatorAccount'),
      });
    }

    const bannedAt = banned ? new Date() : null;

    await tx.update(user).set({ bannedAt }).where(eq(user.id, target.id));

    if (banned) {
      // The other half of the refusal in `@repo/auth`: that hook stops a *new*
      // session being made, this is what happens to the ones already out there.
      // A plain delete rather than Better Auth's own endpoint, because this
      // package has never resolved a session and should not start — the table
      // is the whole truth, there being no `secondaryStorage` here.
      //
      // It is still up to five minutes before it bites: nothing reads this
      // table while `session.cookieCache` holds a valid signed copy. The window
      // is the one `@repo/auth`'s README already documents for a session
      // revoked by hand, and everything writable inside it is invisible to
      // everyone by the read rule anyway.
      await tx.delete(session).where(eq(session.userId, target.id));
    }

    return { handle, banned };
  });
}
