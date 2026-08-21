import { db } from '@repo/db';
import { user } from '@repo/db/schema';
import { USER_ROLE_MODERATOR } from '@repo/contract/moderation';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import {
  createModerator,
  createSpriteRow,
  createUser,
} from '#tests/helpers/db';

describe('who may moderate', () => {
  it('turns away a visitor with no session', async () => {
    const sprite = await createSpriteRow({
      authorId: (await createUser()).id,
    });

    await expect(
      caller().moderation.banSprite({ id: sprite.id }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('turns away somebody signed in who is not one', async () => {
    const reader = await createUser();
    const target = await createSpriteRow({
      authorId: (await createUser()).id,
    });

    // FORBIDDEN and not UNAUTHORIZED: they are somebody, they are just not this.
    await expect(
      caller(sessionFor(reader)).moderation.banSprite({ id: target.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('lets a moderator through', async () => {
    const moderator = await createModerator();
    const target = await createSpriteRow({
      authorId: (await createUser()).id,
    });

    await expect(
      caller(sessionFor(moderator)).moderation.banSprite({ id: target.id }),
    ).resolves.toMatchObject({ banned: true });
  });

  /**
   * The one test that proves `moderatorProcedure` reads the table rather than
   * the session it was handed.
   *
   * It is the whole argument for that read. `session.cookieCache` signs a copy
   * of the row into a cookie and answers from it for five minutes, so a role
   * taken back is still in the session for five minutes — and this is the shape
   * of the request that arrives in that window. `sessionFor` builds the session
   * by hand, which is what makes the two halves expressible apart.
   */
  it('refuses a session that says moderator over a row that says member', async () => {
    const demoted = await createModerator();
    const target = await createSpriteRow({
      authorId: (await createUser()).id,
    });

    // The session in flight still carries the role…
    const stale = sessionFor(demoted);
    expect(stale.user.role).toBe(USER_ROLE_MODERATOR);

    // …and the row no longer does.
    await db
      .update(user)
      .set({ role: 'member' })
      .where(eq(user.id, demoted.id));

    await expect(
      caller(stale).moderation.banSprite({ id: target.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('will not close a moderator’s account, nor the caller’s own', async () => {
    const moderator = await createModerator();
    const other = await createModerator();

    await expect(
      caller(sessionFor(moderator)).moderation.banUser({
        handle: other.handle,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await expect(
      caller(sessionFor(moderator)).moderation.banUser({
        handle: moderator.handle,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
