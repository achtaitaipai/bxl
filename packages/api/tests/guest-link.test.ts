import { transferGuestContent } from '@repo/auth';
import { db } from '@repo/db';
import { notification, sprite, spriteLike } from '@repo/db/schema';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createSpriteRow, createUser } from '#tests/helpers/db';

/**
 * `transferGuestContent` lives in `@repo/auth` — Better Auth calls it from
 * `onLinkAccount`, and `auth` sits below `api` in the dependency graph, so it
 * cannot be a service in `features/sprite`. It is exercised here because this is
 * the only suite with a real database behind it, and because what it must not
 * break is this feature's invariant: `sprite.likeCount` counts the `spriteLike`
 * rows, and no write may move one without the other.
 */
async function readSprite(spriteId: string) {
  const [row] = await db
    .select()
    .from(sprite)
    .where(eq(sprite.id, spriteId))
    .limit(1);

  if (!row) {
    throw new Error(`No sprite ${spriteId}.`);
  }

  return row;
}

async function likersOf(spriteId: string) {
  const rows = await db
    .select({ userId: spriteLike.userId })
    .from(spriteLike)
    .where(eq(spriteLike.spriteId, spriteId));

  return rows.map((row) => row.userId).sort();
}

async function notificationsFor(userId: string) {
  return db
    .select()
    .from(notification)
    .where(eq(notification.recipientId, userId))
    .orderBy(notification.id);
}

describe('transferGuestContent', () => {
  it('hands the guest sprites to the new account', async () => {
    const guest = await createUser({ isAnonymous: true });
    const account = await createUser();
    const drawn = await createSpriteRow({ authorId: guest.id });

    await transferGuestContent({ guestId: guest.id, accountId: account.id });

    expect((await readSprite(drawn.id)).authorId).toBe(account.id);
  });

  it('leaves the address and the edit date alone', async () => {
    const guest = await createUser({ isAnonymous: true });
    const account = await createUser();
    const drawn = await createSpriteRow({ authorId: guest.id });

    await transferGuestContent({ guestId: guest.id, accountId: account.id });

    const row = await readSprite(drawn.id);
    // A slug is what was already shared, and changing hands is not an edit.
    expect(row.slug).toBe(drawn.slug);
    expect(row.updatedAt.getTime()).toBe(drawn.updatedAt.getTime());
  });

  it('moves a like the guest alone held, counter untouched', async () => {
    const author = await createUser();
    const guest = await createUser({ isAnonymous: true });
    const account = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    await caller(sessionFor(guest)).sprite.like({ id: target.id });

    await transferGuestContent({ guestId: guest.id, accountId: account.id });

    expect(await likersOf(target.id)).toEqual([account.id]);
    expect((await readSprite(target.id)).likeCount).toBe(1);
  });

  it('merges a like both held, and brings the counter down with it', async () => {
    const author = await createUser();
    const guest = await createUser({ isAnonymous: true });
    const account = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    await caller(sessionFor(guest)).sprite.like({ id: target.id });
    await caller(sessionFor(account)).sprite.like({ id: target.id });
    expect((await readSprite(target.id)).likeCount).toBe(2);

    await transferGuestContent({ guestId: guest.id, accountId: account.id });

    // One reader now, so one like — and the counter has to say so, or the feed
    // ranks this sprite on a like nobody holds.
    expect(await likersOf(target.id)).toEqual([account.id]);
    expect((await readSprite(target.id)).likeCount).toBe(1);
  });

  it('leaves the rest of the table where it was', async () => {
    const author = await createUser();
    const guest = await createUser({ isAnonymous: true });
    const account = await createUser();
    const stranger = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    const untouched = await createSpriteRow({ authorId: stranger.id });
    await caller(sessionFor(stranger)).sprite.like({ id: target.id });

    await transferGuestContent({ guestId: guest.id, accountId: account.id });

    expect(await likersOf(target.id)).toEqual([stranger.id]);
    expect((await readSprite(untouched.id)).authorId).toBe(stranger.id);
  });

  it('is a no-op when Better Auth reports the same user twice', async () => {
    // The plugin calls the hook before it decides whether the two sessions
    // belong to the same person. Without the guard the collision pass would
    // read every like as a duplicate of itself.
    const author = await createUser();
    const guest = await createUser({ isAnonymous: true });
    const target = await createSpriteRow({ authorId: author.id });
    await caller(sessionFor(guest)).sprite.like({ id: target.id });

    await transferGuestContent({ guestId: guest.id, accountId: guest.id });

    expect(await likersOf(target.id)).toEqual([guest.id]);
    expect((await readSprite(target.id)).likeCount).toBe(1);
  });

  /*
   * The likes move, so what announced them has to move with them — a cascade
   * that took the notice while keeping the vote would leave the author a like
   * they were never told about.
   */
  it('carries what the guest did onto the new account', async () => {
    const guest = await createUser({ isAnonymous: true });
    const account = await createUser();
    const author = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(guest)).sprite.like({ id: target.id });
    await transferGuestContent({ guestId: guest.id, accountId: account.id });

    const [row] = await notificationsFor(author.id);
    expect(row?.actorId).toBe(account.id);
  });

  it('carries what was done to the guest onto the new account', async () => {
    const guest = await createUser({ isAnonymous: true });
    const account = await createUser();
    const reader = await createUser();
    const drawn = await createSpriteRow({ authorId: guest.id });

    await caller(sessionFor(reader)).sprite.like({ id: drawn.id });
    await transferGuestContent({ guestId: guest.id, accountId: account.id });

    expect(await notificationsFor(guest.id)).toHaveLength(0);
    const [row] = await notificationsFor(account.id);
    expect(row?.actorId).toBe(reader.id);
  });

  /*
   * Both sides having liked the same sprite is one line once they are one
   * reader — the same collision the duplicate likes above are about, against
   * the partial unique index this time.
   */
  it('merges a sprite both sides had liked into one line', async () => {
    const guest = await createUser({ isAnonymous: true });
    const account = await createUser();
    const author = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(guest)).sprite.like({ id: target.id });
    await caller(sessionFor(account)).sprite.like({ id: target.id });
    await transferGuestContent({ guestId: guest.id, accountId: account.id });

    const rows = await notificationsFor(author.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.actorId).toBe(account.id);
  });

  /*
   * A guest who liked a sprite belonging to the very account they are about to
   * become. « You liked your own sprite » is not a line this app writes, so the
   * merge must not produce one either.
   */
  it('drops a line that would end up addressed to its own actor', async () => {
    const guest = await createUser({ isAnonymous: true });
    const account = await createUser();
    const owned = await createSpriteRow({ authorId: account.id });

    await caller(sessionFor(guest)).sprite.like({ id: owned.id });
    expect(await notificationsFor(account.id)).toHaveLength(1);

    await transferGuestContent({ guestId: guest.id, accountId: account.id });

    expect(await notificationsFor(account.id)).toHaveLength(0);
  });
});
