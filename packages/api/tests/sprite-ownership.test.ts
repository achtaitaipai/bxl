import { db } from '@repo/db';
import { sprite } from '@repo/db/schema';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createSpriteRow, createUser } from '#tests/helpers/db';

// What an edit may say about a sprite that is out there, which is what
// `createSpriteRow` makes: the drawing is final past publication, so the field
// is left out here — these tests are about who may edit, not about what an edit
// may carry. That one is `sprite-pixels.test.ts`.
const EDIT = {
  title: 'Un titre modifié',
  category: 'people',
} as const;

describe('sprite ownership', () => {
  it('loads the edit form for the owner', async () => {
    const owner = await createUser();
    const target = await createSpriteRow({ authorId: owner.id });

    await expect(
      caller(sessionFor(owner)).sprite.byId({ id: target.id }),
    ).resolves.toMatchObject({ id: target.id, title: target.title });
  });

  it('reads a foreign sprite as not found', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const target = await createSpriteRow({ authorId: owner.id });

    await expect(
      caller(sessionFor(stranger)).sprite.byId({ id: target.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('leaves the row untouched when a stranger tries to update it', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const target = await createSpriteRow({ authorId: owner.id });

    await expect(
      caller(sessionFor(stranger)).sprite.update({ id: target.id, ...EDIT }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const [row] = await db
      .select()
      .from(sprite)
      .where(eq(sprite.id, target.id));
    expect(row?.title).toBe(target.title);
  });

  it('leaves the row in place when a stranger tries to delete it', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const target = await createSpriteRow({ authorId: owner.id });

    await expect(
      caller(sessionFor(stranger)).sprite.remove({ id: target.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const rows = await db.select().from(sprite).where(eq(sprite.id, target.id));
    expect(rows).toHaveLength(1);
  });

  it('lets the owner update and delete', async () => {
    const owner = await createUser();
    const as = caller(sessionFor(owner));
    const target = await createSpriteRow({ authorId: owner.id });

    await as.sprite.update({ id: target.id, ...EDIT });
    await expect(as.sprite.byId({ id: target.id })).resolves.toMatchObject(
      EDIT,
    );

    await as.sprite.remove({ id: target.id });
    expect(
      await db.select().from(sprite).where(eq(sprite.id, target.id)),
    ).toEqual([]);
  });

  it('stamps a created sprite with the caller id', async () => {
    const author = await createUser();

    const { id } = await caller(sessionFor(author)).sprite.create({
      title: 'Le petit fantôme',
      pixels:
        '--1111--' +
        '-111111-' +
        '11011011' +
        '11111111' +
        '11111111' +
        '11111111' +
        '11111111' +
        '1-11-11-',
      category: 'people',
    });

    const [row] = await db.select().from(sprite).where(eq(sprite.id, id));
    expect(row?.authorId).toBe(author.id);
    // The counter starts where the feed expects it to.
    expect(row?.likeCount).toBe(0);
  });
});
