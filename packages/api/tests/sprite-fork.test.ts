import { db } from '@repo/db';
import { sprite } from '@repo/db/schema';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { SPRITE_DRAFT } from '@repo/contract/sprite';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createSpriteRow, createUser, testPixels } from '#tests/helpers/db';

/** The column behind the count, read straight rather than through a procedure. */
async function parentOf(spriteId: string) {
  const [row] = await db
    .select({ forkedFromId: sprite.forkedFromId })
    .from(sprite)
    .where(eq(sprite.id, spriteId))
    .limit(1);

  if (!row) {
    throw new Error(`No sprite ${spriteId}.`);
  }

  return row.forkedFromId;
}

/**
 * Moves one sprite in the feed's own ordering.
 *
 * Written through drizzle because no procedure lets a caller choose when their
 * sprite appeared — `createSprite` stamps it, and `publishSprite` stamps it
 * again.
 */
async function dated(spriteId: string, at: Date) {
  await db.update(sprite).set({ createdAt: at }).where(eq(sprite.id, spriteId));
}

describe('forkedFrom', () => {
  it('records the drawing a sprite was started from', async () => {
    const author = await createUser();
    const original = await createSpriteRow({ authorId: author.id });

    const fork = await caller(sessionFor(author)).sprite.create({
      title: 'Ma version',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: original.id,
    });

    expect(await parentOf(fork.id)).toBe(original.id);
  });

  it('leaves a sprite drawn from nothing unparented', async () => {
    const author = await createUser();

    const drawn = await caller(sessionFor(author)).sprite.create({
      title: 'De zéro',
      pixels: testPixels(),
      category: 'objects',
    });

    expect(await parentOf(drawn.id)).toBeNull();
  });

  // The two ways an id can name something the author could not have started
  // from. Neither costs them the drawing they have just made — see the note in
  // `createSprite`.
  it('drops a parentage naming a sprite nobody can reach', async () => {
    const author = await createUser();
    const hidden = await createSpriteRow({
      authorId: author.id,
      status: SPRITE_DRAFT,
    });

    const fork = await caller(sessionFor(author)).sprite.create({
      title: 'Sur un brouillon',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: hidden.id,
    });

    expect(await parentOf(fork.id)).toBeNull();
  });

  it('drops a parentage naming nothing at all', async () => {
    const author = await createUser();

    const fork = await caller(sessionFor(author)).sprite.create({
      title: 'Sur un fantôme',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: '00000000-0000-4000-8000-000000000000',
    });

    expect(await parentOf(fork.id)).toBeNull();
  });

  it('keeps the fork when its original is deleted', async () => {
    const author = await createUser();
    const original = await createSpriteRow({ authorId: author.id });
    const as = caller(sessionFor(author));

    const fork = await as.sprite.create({
      title: 'La suite',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: original.id,
    });
    await as.sprite.remove({ id: original.id });

    // `on delete set null`: what is lost is the parentage, not the drawing.
    expect(await parentOf(fork.id)).toBeNull();
  });
});

describe('sprite.bySlug forkCount', () => {
  it('counts the published sprites drawn out of one drawing', async () => {
    const author = await createUser();
    const original = await createSpriteRow({ authorId: author.id });
    const as = caller(sessionFor(author));

    await as.sprite.create({
      title: 'Fork un',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: original.id,
    });
    await as.sprite.create({
      title: 'Fork deux',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: original.id,
    });

    const read = await caller().sprite.bySlug({ slug: original.slug });

    expect(read.forkCount).toBe(2);
  });

  it('leaves a fork its author set aside out of the count', async () => {
    const author = await createUser();
    const original = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(author)).sprite.create({
      title: 'Pas encore prêt',
      pixels: testPixels(),
      category: 'objects',
      status: SPRITE_DRAFT,
      forkedFrom: original.id,
    });

    const read = await caller().sprite.bySlug({ slug: original.slug });

    expect(read.forkCount).toBe(0);
  });

  it('is zero on a sprite nobody has drawn from', async () => {
    const author = await createUser();
    const original = await createSpriteRow({ authorId: author.id });

    const read = await caller().sprite.bySlug({ slug: original.slug });

    expect(read.forkCount).toBe(0);
  });
});

describe('sprite.bySlug forkedFrom', () => {
  it('names the drawing a fork was started from', async () => {
    const author = await createUser();
    const original = await createSpriteRow({ authorId: author.id });

    const fork = await caller(sessionFor(author)).sprite.create({
      title: 'Ma version',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: original.id,
    });

    const read = await caller().sprite.bySlug({ slug: fork.slug });

    // The title and the address, which is the whole of what a link needs.
    expect(read.forkedFrom).toEqual({
      slug: original.slug,
      title: original.title,
    });
  });

  it('is null on a sprite drawn from an empty artboard', async () => {
    const author = await createUser();
    const drawn = await createSpriteRow({ authorId: author.id });

    const read = await caller().sprite.bySlug({ slug: drawn.slug });

    expect(read.forkedFrom).toBeNull();
  });

  it('is null once the original is deleted', async () => {
    const author = await createUser();
    const original = await createSpriteRow({ authorId: author.id });
    const as = caller(sessionFor(author));

    const fork = await as.sprite.create({
      title: 'La suite',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: original.id,
    });
    await as.sprite.remove({ id: original.id });

    const read = await caller().sprite.bySlug({ slug: fork.slug });

    expect(read.forkedFrom).toBeNull();
  });
});

describe('sprite.forks', () => {
  it('lists what was drawn out of one sprite, the newest first', async () => {
    const author = await createUser();
    const original = await createSpriteRow({ authorId: author.id });
    const as = caller(sessionFor(author));

    const first = await as.sprite.create({
      title: 'Le premier',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: original.id,
    });
    const second = await as.sprite.create({
      title: 'Le second',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: original.id,
    });
    // Two rows written in the same millisecond tie on `created_at`, and the
    // keyset then falls to the id — which is a uuid, so insertion order says
    // nothing about it. Dated apart, so what is asserted below is the ordering
    // the list claims rather than the tie-break under it.
    await dated(first.id, new Date('2026-08-01T10:00:00Z'));
    await dated(second.id, new Date('2026-08-02T10:00:00Z'));

    const { items } = await caller().sprite.forks({
      id: original.id,
      limit: 10,
    });

    expect(items.map((item) => item.id)).toEqual([second.id, first.id]);
  });

  it('leaves out the sprites that were drawn from something else', async () => {
    const author = await createUser();
    const original = await createSpriteRow({ authorId: author.id });
    await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(author)).sprite.create({
      title: 'Le seul',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: original.id,
    });

    const { items } = await caller().sprite.forks({
      id: original.id,
      limit: 10,
    });

    expect(items).toHaveLength(1);
  });

  it('paginates like the feed it is cut from', async () => {
    const author = await createUser();
    const original = await createSpriteRow({ authorId: author.id });
    const as = caller(sessionFor(author));

    for (const title of ['Une', 'Deux', 'Trois']) {
      await as.sprite.create({
        title,
        pixels: testPixels(),
        category: 'objects',
        forkedFrom: original.id,
      });
    }

    const first = await caller().sprite.forks({ id: original.id, limit: 2 });
    const second = await caller().sprite.forks({
      id: original.id,
      limit: 2,
      cursor: first.nextCursor ?? undefined,
    });

    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).not.toBeNull();
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    // No row on both pages: the keyset cuts between them rather than around.
    const seen = [...first.items, ...second.items].map((item) => item.id);
    expect(new Set(seen).size).toBe(3);
  });

  it('reads a draft as not found for anyone but its author', async () => {
    const author = await createUser();
    const stranger = await createUser();
    const hidden = await createSpriteRow({
      authorId: author.id,
      status: SPRITE_DRAFT,
    });

    await expect(
      caller(sessionFor(stranger)).sprite.forks({ id: hidden.id, limit: 10 }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      caller(sessionFor(author)).sprite.forks({ id: hidden.id, limit: 10 }),
    ).resolves.toMatchObject({ items: [] });
  });

  it('reads an id naming nothing as not found', async () => {
    await expect(
      caller().sprite.forks({
        id: '00000000-0000-4000-8000-000000000000',
        limit: 10,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
