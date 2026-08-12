import { db } from '@repo/db';
import { sprite, spriteLike } from '@repo/db/schema';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createSpriteRow, createUser } from '#tests/helpers/db';

/** The counter is a cache of these rows; every test here checks the two agree. */
async function countLikes(spriteId: string) {
  const rows = await db
    .select({ userId: spriteLike.userId })
    .from(spriteLike)
    .where(eq(spriteLike.spriteId, spriteId));

  return rows.length;
}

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

describe('sprite.like', () => {
  it('adds one like and moves the counter with it', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    const result = await caller(sessionFor(reader)).sprite.like({
      id: target.id,
    });

    expect(result).toEqual({
      id: target.id,
      likeCount: 1,
      likedByMe: true,
    });
    expect(await countLikes(target.id)).toBe(1);
  });

  it('counts a repeated like once', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    const as = caller(sessionFor(reader));

    await as.sprite.like({ id: target.id });
    // A double click, or a request the client retried.
    const again = await as.sprite.like({ id: target.id });

    expect(again.likeCount).toBe(1);
    expect(await countLikes(target.id)).toBe(1);
  });

  it('never takes the counter below zero', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    const as = caller(sessionFor(reader));

    await as.sprite.unlike({ id: target.id });
    const again = await as.sprite.unlike({ id: target.id });

    expect(again.likeCount).toBe(0);
    expect(await countLikes(target.id)).toBe(0);
  });

  it('keeps the counter and the rows in step across a sequence', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    const as = caller(sessionFor(reader));

    await as.sprite.like({ id: target.id });
    await as.sprite.like({ id: target.id });
    await as.sprite.unlike({ id: target.id });
    await as.sprite.like({ id: target.id });

    const row = await readSprite(target.id);
    expect(row.likeCount).toBe(await countLikes(target.id));
    expect(row.likeCount).toBe(1);
  });

  it('does not count as an edit', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(reader)).sprite.like({ id: target.id });

    // The service restates `updatedAt` on purpose, to defeat the `$onUpdate`
    // that would otherwise fire on any update of the row.
    const row = await readSprite(target.id);
    expect(row.updatedAt.getTime()).toBe(target.updatedAt.getTime());
  });

  it('reads a stale id as not found rather than a driver error', async () => {
    const reader = await createUser();
    const unknown = '00000000-0000-4000-8000-000000000000';

    await expect(
      caller(sessionFor(reader)).sprite.like({ id: unknown }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('likedByMe', () => {
  it('is false signed out, whoever else has liked', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    await caller(sessionFor(reader)).sprite.like({ id: target.id });

    const { items } = await caller().sprite.list({ limit: 10 });

    expect(items[0]).toMatchObject({ likeCount: 1, likedByMe: false });
  });

  it('separates one reader own likes from everyone else', async () => {
    const author = await createUser();
    const liker = await createUser();
    const other = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    await caller(sessionFor(liker)).sprite.like({ id: target.id });

    const seenByLiker = await caller(sessionFor(liker)).sprite.list({
      limit: 10,
    });
    const seenByOther = await caller(sessionFor(other)).sprite.list({
      limit: 10,
    });

    expect(seenByLiker.items[0]).toMatchObject({
      likeCount: 1,
      likedByMe: true,
    });
    expect(seenByOther.items[0]).toMatchObject({
      likeCount: 1,
      likedByMe: false,
    });
  });
});
