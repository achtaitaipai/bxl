import { db } from '@repo/db';
import { spriteLike, userProfile } from '@repo/db/schema';
import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { SPRITE_DRAFT } from '@repo/contract/sprite';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createSpriteRow, createUser } from '#tests/helpers/db';

/**
 * Moves one like back in time.
 *
 * The list is ordered by the moment of the like, and a test that writes three of
 * them in the same millisecond would be asserting on the tie-break rather than
 * on the order. Written through drizzle because no procedure lets a caller
 * choose when they liked something.
 */
async function likedAt(spriteId: string, userId: string, at: Date) {
  await db
    .update(spriteLike)
    .set({ createdAt: at })
    .where(
      and(eq(spriteLike.spriteId, spriteId), eq(spriteLike.userId, userId)),
    );
}

describe('sprite.likers', () => {
  it('names who liked the sprite, the most recent first', async () => {
    const author = await createUser();
    const early = await createUser({ name: 'Marie' });
    const late = await createUser({ name: 'Paul' });
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(early)).sprite.like({ id: target.id });
    await likedAt(target.id, early.id, new Date('2026-08-01T10:00:00Z'));
    await caller(sessionFor(late)).sprite.like({ id: target.id });
    await likedAt(target.id, late.id, new Date('2026-08-02T10:00:00Z'));

    const { items } = await caller().sprite.likers({
      id: target.id,
      limit: 10,
    });

    expect(items.map((item) => item.name)).toEqual(['Paul', 'Marie']);
  });

  it('carries the name and never the address', async () => {
    const author = await createUser();
    const reader = await createUser({ name: 'Marie' });
    const target = await createSpriteRow({ authorId: author.id });
    await caller(sessionFor(reader)).sprite.like({ id: target.id });

    const { items } = await caller().sprite.likers({
      id: target.id,
      limit: 10,
    });

    expect(items[0]).toMatchObject({ id: reader.id, name: 'Marie' });
    expect(items[0]).not.toHaveProperty('email');
  });

  /*
   * The same three columns a byline carries anywhere else, so the list can be a
   * way to the people in it rather than a wall of names.
   */
  it('carries the address and the face the reader wears', async () => {
    const author = await createUser();
    const reader = await createUser();
    const worn = await createSpriteRow({ authorId: reader.id });
    await db
      .update(userProfile)
      .set({ avatarSpriteId: worn.id })
      .where(eq(userProfile.userId, reader.id));

    const target = await createSpriteRow({ authorId: author.id });
    await caller(sessionFor(reader)).sprite.like({ id: target.id });

    const { items } = await caller().sprite.likers({
      id: target.id,
      limit: 10,
    });

    expect(items[0]).toMatchObject({
      handle: reader.handle,
      avatar: { pixels: worn.pixels, seed: reader.avatarSeed },
    });
  });

  /*
   * The left joins leave one hole: an account whose profile row was never
   * written. It has no page to point at, and the browser reads that as « not a
   * link » rather than as an error — so the avatar still has to be answerable.
   */
  it('answers a face but no address for an account with no profile', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    await caller(sessionFor(reader)).sprite.like({ id: target.id });
    await db.delete(userProfile).where(eq(userProfile.userId, reader.id));

    const { items } = await caller().sprite.likers({
      id: target.id,
      limit: 10,
    });

    expect(items[0]).toMatchObject({
      handle: null,
      avatar: { pixels: null },
    });
    expect(items[0]?.avatar.seed).toEqual(expect.any(Number));
  });

  it('answers an empty list rather than nothing when nobody has', async () => {
    const author = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    const { items, nextCursor } = await caller().sprite.likers({
      id: target.id,
      limit: 10,
    });

    expect(items).toEqual([]);
    expect(nextCursor).toBeNull();
  });

  it('paginates on the moment of the like', async () => {
    const author = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    // Three readers, three distinct instants, so the order under test is the
    // one the list claims rather than whatever the writes happened to produce.
    for (const [index, name] of ['Un', 'Deux', 'Trois'].entries()) {
      const reader = await createUser({ name });
      await caller(sessionFor(reader)).sprite.like({ id: target.id });
      await likedAt(
        target.id,
        reader.id,
        new Date(`2026-08-0${index + 1}T10:00:00Z`),
      );
    }

    const first = await caller().sprite.likers({ id: target.id, limit: 2 });
    const second = await caller().sprite.likers({
      id: target.id,
      limit: 2,
      cursor: first.nextCursor ?? undefined,
    });

    expect(first.items.map((item) => item.name)).toEqual(['Trois', 'Deux']);
    expect(second.items.map((item) => item.name)).toEqual(['Un']);
    expect(second.nextCursor).toBeNull();
  });

  it('refuses a cursor of the wrong shape', async () => {
    const author = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await expect(
      caller().sprite.likers({ id: target.id, limit: 10, cursor: 'nope' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('reads a draft as not found for anyone but its author', async () => {
    const author = await createUser();
    const stranger = await createUser();
    const hidden = await createSpriteRow({
      authorId: author.id,
      status: SPRITE_DRAFT,
    });

    await expect(
      caller(sessionFor(stranger)).sprite.likers({ id: hidden.id, limit: 10 }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      caller(sessionFor(author)).sprite.likers({ id: hidden.id, limit: 10 }),
    ).resolves.toMatchObject({ items: [] });
  });

  it('reads an id naming nothing as not found', async () => {
    await expect(
      caller().sprite.likers({
        id: '00000000-0000-4000-8000-000000000000',
        limit: 10,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
