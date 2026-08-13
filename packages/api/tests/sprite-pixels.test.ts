import { db } from '@repo/db';
import { sprite } from '@repo/db/schema';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createSpriteRow, createUser, testPixels } from '#tests/helpers/db';

/** The drawing two authors are about to want at the same time. */
const GHOST =
  '--1111--' +
  '-111111-' +
  '11011011' +
  '11111111' +
  '11111111' +
  '11111111' +
  '11111111' +
  '1-11-11-';

async function publisher() {
  return caller(sessionFor(await createUser()));
}

describe('sprite.create drawing', () => {
  it('takes a drawing nobody has published', async () => {
    const as = await publisher();

    await expect(
      as.sprite.create({ title: 'Fantôme', pixels: GHOST, category: 'people' }),
    ).resolves.toMatchObject({ slug: 'fantome' });
  });

  it('refuses one the table already holds, whoever drew it first', async () => {
    const first = await publisher();
    await first.sprite.create({
      title: 'Fantôme',
      pixels: GHOST,
      category: 'people',
    });

    const second = await publisher();

    await expect(
      second.sprite.create({
        // Another author, another title, another category — the drawing is the
        // only thing the two have in common, and it is enough.
        title: 'Revenant',
        pixels: GHOST,
        category: 'symbols',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });

    expect(await db.select().from(sprite)).toHaveLength(1);
  });

  it('writes no row for the refused create — not even the slug it would have taken', async () => {
    const first = await publisher();
    await first.sprite.create({
      title: 'Fantôme',
      pixels: GHOST,
      category: 'people',
    });

    const second = await publisher();
    await expect(
      second.sprite.create({
        title: 'Fantôme',
        pixels: GHOST,
        category: 'people',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });

    // `fantome-2` was never claimed, so the next legal create takes it.
    await expect(
      second.sprite.create({
        title: 'Fantôme',
        pixels: testPixels(),
        category: 'people',
      }),
    ).resolves.toMatchObject({ slug: 'fantome-2' });
  });
});

describe('sprite.update drawing', () => {
  it('leaves an edit that keeps its own drawing alone', async () => {
    const owner = await createUser();
    const target = await createSpriteRow({ authorId: owner.id });

    await expect(
      caller(sessionFor(owner)).sprite.update({
        id: target.id,
        title: 'Un titre modifié',
        // The row's own drawing: the only match is itself.
        pixels: target.pixels,
        category: 'symbols',
      }),
    ).resolves.toMatchObject({ id: target.id });
  });

  it('refuses an edit onto someone else’s drawing, and keeps the row as it was', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const target = await createSpriteRow({ authorId: owner.id });
    const other = await createSpriteRow({ authorId: stranger.id });

    await expect(
      caller(sessionFor(owner)).sprite.update({
        id: target.id,
        title: 'Un titre modifié',
        pixels: other.pixels,
        category: 'symbols',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });

    // The check runs before the update, so the title it carried never landed.
    const [row] = await db
      .select()
      .from(sprite)
      .where(eq(sprite.id, target.id));
    expect(row?.title).toBe(target.title);
    expect(row?.pixels).toBe(target.pixels);
  });

  it('reads a foreign sprite as not found rather than as a duplicate', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const target = await createSpriteRow({ authorId: owner.id });

    await expect(
      caller(sessionFor(stranger)).sprite.update({
        id: target.id,
        title: 'Un titre modifié',
        // A drawing that is taken — by the very row the stranger cannot edit.
        pixels: target.pixels,
        category: 'symbols',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
