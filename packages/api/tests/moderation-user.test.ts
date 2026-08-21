import { db } from '@repo/db';
import { session } from '@repo/db/schema';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import {
  createModerator,
  createSpriteRow,
  createUser,
} from '#tests/helpers/db';

const ids = (page: { items: { id: string }[] }) =>
  page.items.map((item) => item.id);

/** An account with two drawings out in the world, then closed. */
async function bannedAccount() {
  const closed = await createUser();
  const moderator = await createModerator();
  const drawings = [
    await createSpriteRow({ authorId: closed.id }),
    await createSpriteRow({ authorId: closed.id }),
  ];

  await caller(sessionFor(moderator)).moderation.banUser({
    handle: closed.handle,
  });

  return { closed, moderator, drawings };
}

describe('a closed account and the gallery', () => {
  it('takes everything it drew with it, count included', async () => {
    const { drawings } = await bannedAccount();

    const feed = await caller().sprite.list({ limit: 20 });
    const total = await caller().sprite.count({});

    for (const drawing of drawings) {
      expect(ids(feed)).not.toContain(drawing.id);
      await expect(
        caller().sprite.bySlug({ slug: drawing.slug }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
    expect(total.total).toBe(feed.items.length);
  });

  it('says so on the sprite rather than on the drawing, for a moderator', async () => {
    const { moderator, drawings } = await bannedAccount();
    const [first] = drawings;

    const seen = await caller(sessionFor(moderator)).sprite.bySlug({
      slug: first!.slug,
    });

    // Which of the two bans it is matters: unbanning the sprite from its own
    // page would be undoing the wrong one.
    expect(seen.banned).toBe('author');
  });

  it('closes its profile, and the two tabs that hang off the handle', async () => {
    const { closed } = await bannedAccount();

    for (const attempt of [
      () => caller().profile.byHandle({ handle: closed.handle }),
      () => caller().profile.sprites({ handle: closed.handle, limit: 20 }),
      () => caller().profile.likes({ handle: closed.handle, limit: 20 }),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
  });

  it('closes it to its owner too, not only to strangers', async () => {
    const { closed } = await bannedAccount();

    // What is hidden is hidden from everyone but a moderator. The alternative
    // needs a third state to say how « banned » differs from « banned, except
    // for you ».
    await expect(
      caller(sessionFor(closed)).profile.byHandle({ handle: closed.handle }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('opens to a moderator, marked', async () => {
    const { closed, moderator } = await bannedAccount();

    const profile = await caller(sessionFor(moderator)).profile.byHandle({
      handle: closed.handle,
    });

    expect(profile.banned).toBe(true);
    expect(profile.spriteCount).toBe(2);
  });

  it('stops being a face on everybody else’s pages', async () => {
    const closed = await createUser();
    const moderator = await createModerator();
    const face = await createSpriteRow({ authorId: closed.id });

    await caller(sessionFor(closed)).profile.setAvatar({ spriteId: face.id });
    await caller(sessionFor(moderator)).moderation.banUser({
      handle: closed.handle,
    });

    const seen = await caller(sessionFor(moderator)).profile.byHandle({
      handle: closed.handle,
    });

    // The moderator reads past the ban, so they see the real drawing — which is
    // the point of being shown it at all. Everyone else has already lost the
    // whole page.
    expect(seen.avatar.pixels).toBe(face.pixels);
  });

  it('signs the account out of every browser it was in', async () => {
    const closed = await createUser();
    const moderator = await createModerator();

    await db.insert(session).values({
      id: `test-live-${closed.id}`,
      token: `test-live-token-${closed.id}`,
      userId: closed.id,
      expiresAt: new Date(Date.now() + 3_600_000),
      updatedAt: new Date(),
    });

    await caller(sessionFor(moderator)).moderation.banUser({
      handle: closed.handle,
    });

    const left = await db
      .select({ id: session.id })
      .from(session)
      .where(eq(session.userId, closed.id));

    expect(left).toHaveLength(0);
  });

  it('takes its likes out of somebody else’s tab', async () => {
    const author = await createUser();
    const closed = await createUser();
    const moderator = await createModerator();
    const drawing = await createSpriteRow({ authorId: author.id });

    // The reader whose tab this is stays open; the drawing in it does not.
    await caller(sessionFor(closed)).sprite.like({ id: drawing.id });
    await caller(sessionFor(moderator)).moderation.banUser({
      handle: author.handle,
    });

    const tab = await caller().profile.likes({
      handle: closed.handle,
      limit: 20,
    });
    const profile = await caller().profile.byHandle({ handle: closed.handle });

    expect(ids(tab)).not.toContain(drawing.id);
    expect(profile.likeCount).toBe(0);
  });

  it('comes back whole when it is reopened', async () => {
    const { closed, moderator, drawings } = await bannedAccount();

    await caller(sessionFor(moderator)).moderation.unbanUser({
      handle: closed.handle,
    });

    const feed = await caller().sprite.list({ limit: 20 });
    const profile = await caller().profile.byHandle({ handle: closed.handle });

    expect(profile.banned).toBe(false);
    for (const drawing of drawings) {
      expect(ids(feed)).toContain(drawing.id);
    }
  });
});
