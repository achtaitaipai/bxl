import { listSitemapSprites } from '@repo/api';
import { describe, expect, it } from 'vitest';
import { createSpriteRow, createUser } from '#tests/helpers/db';

/*
 * The sitemap lists what a stranger may open and nothing else — the same rule
 * as the link preview, read over the whole table instead of one address. An
 * entry a crawler follows into a 404 is worse than a missing one, and an entry
 * for a draft is a leak.
 */

const slugs = async () => (await listSitemapSprites()).map((s) => s.slug);

describe('the sitemap', () => {
  it('lists a published drawing, with the moment it last changed', async () => {
    const author = await createUser();
    const published = await createSpriteRow({ authorId: author.id });

    const entries = await listSitemapSprites();

    expect(entries).toContainEqual({
      slug: published.slug,
      updatedAt: published.updatedAt,
    });
  });

  it('lists a drawing the gallery inherited', async () => {
    // No author is not a closed author: the join that checks the second must
    // not drop the first.
    const inherited = await createSpriteRow({ authorId: null });

    expect(await slugs()).toContain(inherited.slug);
  });

  it('leaves out a draft', async () => {
    const author = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    expect(await slugs()).not.toContain(draft.slug);
  });

  it('leaves out a banned drawing', async () => {
    const author = await createUser();
    const banned = await createSpriteRow({
      authorId: author.id,
      bannedAt: new Date(),
    });

    expect(await slugs()).not.toContain(banned.slug);
  });

  it('leaves out everything a closed account drew', async () => {
    const author = await createUser({ bannedAt: new Date() });
    const theirs = await createSpriteRow({ authorId: author.id });

    expect(await slugs()).not.toContain(theirs.slug);
  });

  it('puts the newest first', async () => {
    const author = await createUser();
    const older = await createSpriteRow({
      authorId: author.id,
      createdAt: new Date('2024-01-01T00:00:00Z'),
    });
    const newer = await createSpriteRow({
      authorId: author.id,
      createdAt: new Date('2024-06-01T00:00:00Z'),
    });

    const listed = await slugs();

    expect(listed.indexOf(newer.slug)).toBeLessThan(listed.indexOf(older.slug));
  });
});
