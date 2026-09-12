import { db } from '@repo/db';
import { sprite } from '@repo/db/schema';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { slugify } from '#features/sprite/service';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createSpriteRow, createUser, testPixels } from '#tests/helpers/db';

/**
 * Only the title varies across this file; the rest is a legal sprite — a
 * drawing of its own each time, `sprite_pixels_unique` being a rule these tests
 * are not about.
 */
async function publish(title: string, pixels = testPixels()) {
  const author = await createUser();

  return caller(sessionFor(author)).sprite.create({
    title,
    pixels,
    category: 'objects',
  });
}

describe('slugify', () => {
  it.each([
    ['Château fort', 'chateau-fort'],
    // NFD leaves both ligatures alone, so they are spelled out before it runs.
    ['Cœur', 'coeur'],
    ['Nævus', 'naevus'],
    ['  Épée  d’or !  ', 'epee-d-or'],
    ['UPPER Case', 'upper-case'],
    ['déjà-vu', 'deja-vu'],
  ])('turns %j into %j', (title, expected) => {
    expect(slugify(title)).toBe(expected);
  });

  it('falls back rather than returning an empty address', () => {
    expect(slugify('🙂🙂')).toBe('sprite');
  });
});

describe('sprite.create slug', () => {
  it('derives it from the title', async () => {
    await expect(publish('Château fort')).resolves.toMatchObject({
      slug: 'chateau-fort',
    });
  });

  it('suffixes each further sprite that wants the same one', async () => {
    await publish('Château fort');

    await expect(publish('Château fort')).resolves.toMatchObject({
      slug: 'chateau-fort-2',
    });
    await expect(publish('Chateau  fort')).resolves.toMatchObject({
      slug: 'chateau-fort-3',
    });
  });

  it('suffixes two writers racing for the same one', async () => {
    // The whole reason the scan and the insert share a transaction, and the
    // reason `@repo/db` queues them: started together, these two would
    // otherwise either read the same free slug — one then dies on
    // `sprite_slug_unique` — or collide on the write lock and die on
    // `SQLITE_BUSY`. Both are `INTERNAL_SERVER_ERROR` to the author.
    const [first, second] = await Promise.all([
      publish('Château fort'),
      publish('Château fort'),
    ]);

    expect([first.slug, second.slug].sort()).toEqual([
      'chateau-fort',
      'chateau-fort-2',
    ]);
  });

  it('does not treat a longer slug as a numbered sibling', async () => {
    // `chateau-fort` matches the scan for `chateau`, but it is not
    // `chateau-<digits>` — so `chateau` is still free.
    await publish('Château fort');

    await expect(publish('Château')).resolves.toMatchObject({
      slug: 'chateau',
    });
  });

  it('suffixes the fallback too', async () => {
    // A single emoji is enough: `TITLE_MIN_LENGTH` counts UTF-16 units, and one
    // is two of them.
    await expect(publish('🙂')).resolves.toMatchObject({ slug: 'sprite' });
    await expect(publish('🚀')).resolves.toMatchObject({ slug: 'sprite-2' });
  });
});

describe('sprite.bySlug', () => {
  it('answers the address the create returned', async () => {
    const pixels = testPixels();
    const { slug } = await publish('Château fort', pixels);

    await expect(caller().sprite.bySlug({ slug })).resolves.toMatchObject({
      slug: 'chateau-fort',
      title: 'Château fort',
      pixels,
    });
  });

  it('answers signed out — a shared link has no session behind it', async () => {
    const author = await createUser();
    const row = await createSpriteRow({ authorId: author.id, likeCount: 3 });

    await expect(
      caller().sprite.bySlug({ slug: row.slug }),
    ).resolves.toMatchObject({
      likeCount: 3,
      likedByMe: false,
      author: { name: author.name },
    });
  });

  it('reads the viewer’s own like when there is a session', async () => {
    const author = await createUser();
    const row = await createSpriteRow({ authorId: author.id });
    const as = caller(sessionFor(author));

    await as.sprite.like({ id: row.id });

    await expect(as.sprite.bySlug({ slug: row.slug })).resolves.toMatchObject({
      likedByMe: true,
      likeCount: 1,
    });
  });

  it('is a 404 for an address nobody claimed', async () => {
    await expect(
      caller().sprite.bySlug({ slug: 'jamais-dessine' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses what `slugify` could never have produced', async () => {
    // The router's `$slug` segment picks up anything one segment long, so the
    // shape is checked before it becomes a query.
    await expect(
      caller().sprite.bySlug({ slug: 'Château Fort' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});

describe('sprite.update slug', () => {
  it('leaves it where it was, because it is an address', async () => {
    const author = await createUser();
    const as = caller(sessionFor(author));
    const pixels = testPixels();
    const created = await as.sprite.create({
      title: 'Château fort',
      pixels,
      category: 'objects',
    });

    await as.sprite.update({
      id: created.id,
      title: 'Donjon',
      // No drawing: the sprite was published on creation, and past that an edit
      // carries the title and the category alone.
      category: 'objects',
    });

    const [row] = await db
      .select()
      .from(sprite)
      .where(eq(sprite.id, created.id));

    expect(row?.title).toBe('Donjon');
    expect(row?.slug).toBe('chateau-fort');
  });
});
