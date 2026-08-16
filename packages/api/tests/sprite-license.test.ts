import { db } from '@repo/db';
import { sprite } from '@repo/db/schema';
import { SPRITE_LICENSE } from '@repo/contract/sprite';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createSpriteRow, createUser, testPixels } from '#tests/helpers/db';

/**
 * The licence is the one thing publishing does that cannot be undone, so what
 * is pinned here is when it is written and when it is not: it follows the
 * gesture that puts a sprite in the world, never the row's later edits, and a
 * draft carries none at all.
 *
 * Read off the row rather than off what a procedure returns: the column is the
 * record, and the record is the point.
 */
async function licenseOf(id: string) {
  const [row] = await db.select().from(sprite).where(eq(sprite.id, id));

  return row?.license;
}

describe('sprite.create', () => {
  it('stamps the licence on a sprite published outright', async () => {
    const author = await createUser();

    const created = await caller(sessionFor(author)).sprite.create({
      title: 'Fantôme',
      pixels: testPixels(),
      category: 'people',
    });

    expect(await licenseOf(created.id)).toBe(SPRITE_LICENSE);
  });

  it('leaves a draft under none — it has been released to nobody', async () => {
    const author = await createUser();

    const created = await caller(sessionFor(author)).sprite.create({
      title: 'Fantôme',
      pixels: testPixels(),
      category: 'people',
      status: 'draft',
    });

    expect(await licenseOf(created.id)).toBeNull();
  });
});

describe('sprite.publish', () => {
  it('stamps the licence with the same write that sends the draft out', async () => {
    const author = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    expect(await licenseOf(draft.id)).toBeNull();

    await caller(sessionFor(author)).sprite.publish({ id: draft.id });

    expect(await licenseOf(draft.id)).toBe(SPRITE_LICENSE);
  });

  it('writes nothing on a sprite it refuses', async () => {
    const author = await createUser();
    const stranger = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    await expect(
      caller(sessionFor(stranger)).sprite.publish({ id: draft.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(await licenseOf(draft.id)).toBeNull();
  });
});

describe('sprite.update', () => {
  it('leaves the licence where publication put it', async () => {
    const author = await createUser();
    const published = await createSpriteRow({ authorId: author.id });

    // Retitling and reclassing are the whole of what an edit may do to a sprite
    // that is out there — the drawing the licence was granted over is final. The
    // licence itself is not among the fields `updateSpriteInput` carries, so the
    // release survives an author who changes their mind about the rest.
    await caller(sessionFor(author)).sprite.update({
      id: published.id,
      title: 'Un titre modifié',
      category: 'symbols',
    });

    expect(await licenseOf(published.id)).toBe(SPRITE_LICENSE);
  });
});

describe('what a reader is told', () => {
  it('carries the licence on the public page, read off the row', async () => {
    const author = await createUser();
    const published = await createSpriteRow({ authorId: author.id });

    await expect(
      caller().sprite.bySlug({ slug: published.slug }),
    ).resolves.toMatchObject({ license: SPRITE_LICENSE });
  });

  it('carries none on a draft, which only its author can open', async () => {
    const author = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    await expect(
      caller(sessionFor(author)).sprite.bySlug({ slug: draft.slug }),
    ).resolves.toMatchObject({ license: null });
  });
});
