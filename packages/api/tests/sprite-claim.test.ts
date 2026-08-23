import { db } from '@repo/db';
import { sprite } from '@repo/db/schema';
import { SPRITE_DRAFT } from '@repo/contract/sprite';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import {
  createModerator,
  createSpriteRow,
  createUser,
} from '#tests/helpers/db';

/**
 * « This one is mine », on the drawings this gallery inherited.
 *
 * Nothing here can check the claim itself — the old gallery kept no record of
 * who drew what, which is the reason the column is nullable at all. What the
 * suite pins is everything around it: who may make one, on what, and that it
 * happens exactly once.
 */
const authorless = () => createSpriteRow({ authorId: null });

async function authorOf(spriteId: string) {
  const [row] = await db
    .select({ authorId: sprite.authorId })
    .from(sprite)
    .where(eq(sprite.id, spriteId))
    .limit(1);

  return row?.authorId ?? null;
}

describe('sprite.claim', () => {
  it('puts the reader’s name under a drawing that had none', async () => {
    const reader = await createUser();
    const row = await authorless();

    await caller(sessionFor(reader)).sprite.claim({ id: row.id });

    expect(await authorOf(row.id)).toBe(reader.id);
  });

  it('shows up as the byline from then on', async () => {
    const reader = await createUser();
    const row = await authorless();

    await caller(sessionFor(reader)).sprite.claim({ id: row.id });
    const found = await caller().sprite.bySlug({ slug: row.slug });

    expect(found.author).toMatchObject({ id: reader.id, name: reader.name });
  });

  it('makes it theirs to edit, which it was nobody’s to before', async () => {
    const reader = await createUser();
    const row = await authorless();

    // The same call, on either side of the claim. Before it the sprite belongs
    // to nobody and `ownSprite` matches no row; after it, it is an ordinary edit.
    await expect(
      caller(sessionFor(reader)).sprite.update({
        id: row.id,
        title: 'Mine now',
        category: 'objects',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await caller(sessionFor(reader)).sprite.claim({ id: row.id });

    await expect(
      caller(sessionFor(reader)).sprite.update({
        id: row.id,
        title: 'Mine now',
        category: 'objects',
      }),
    ).resolves.toBeDefined();
  });

  it('happens once: the second claim finds nothing to take', async () => {
    const first = await createUser();
    const second = await createUser();
    const row = await authorless();

    await caller(sessionFor(first)).sprite.claim({ id: row.id });

    // `is null` lives in the UPDATE's own WHERE, so the loser of a race and
    // somebody claiming an authored sprite get the same answer — which is the
    // true one either way: what they asked for is not there.
    await expect(
      caller(sessionFor(second)).sprite.claim({ id: row.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(await authorOf(row.id)).toBe(first.id);
  });

  it('leaves the row alone when two readers claim at once', async () => {
    const first = await createUser();
    const second = await createUser();
    const row = await authorless();

    // Both sent before either is awaited. SQLite admits one writer, so this is
    // the race the WHERE clause exists for rather than a theoretical one.
    const results = await Promise.allSettled([
      caller(sessionFor(first)).sprite.claim({ id: row.id }),
      caller(sessionFor(second)).sprite.claim({ id: row.id }),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect([first.id, second.id]).toContain(await authorOf(row.id));
  });

  it('refuses a drawing that already has an author', async () => {
    const author = await createUser();
    const reader = await createUser();
    const row = await createSpriteRow({ authorId: author.id });

    await expect(
      caller(sessionFor(reader)).sprite.claim({ id: row.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(await authorOf(row.id)).toBe(author.id);
  });

  it('refuses a guest, who could not keep it', async () => {
    const guest = await createUser({ isAnonymous: true });
    const row = await authorless();

    // FORBIDDEN rather than NOT_FOUND: the drawing is there and the gesture is
    // real, the caller is simply not somebody who can still be reached tomorrow.
    await expect(
      caller(sessionFor(guest)).sprite.claim({ id: row.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect(await authorOf(row.id)).toBeNull();
  });

  it('refuses a visitor with no session at all', async () => {
    const row = await authorless();

    await expect(caller().sprite.claim({ id: row.id })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  });

  it('refuses a drawing a moderator has taken out of the world', async () => {
    const moderator = await createModerator();
    const reader = await createUser();
    const row = await authorless();

    await caller(sessionFor(moderator)).moderation.banSprite({ id: row.id });

    await expect(
      caller(sessionFor(reader)).sprite.claim({ id: row.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(await authorOf(row.id)).toBeNull();
  });

  it('refuses a draft, which nothing here can produce anyway', async () => {
    const reader = await createUser();
    // Not a state the import ever produced — it carried published rows alone —
    // so this pins the clause rather than a reachable case.
    const row = await createSpriteRow({ authorId: null, status: SPRITE_DRAFT });

    await expect(
      caller(sessionFor(reader)).sprite.claim({ id: row.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
