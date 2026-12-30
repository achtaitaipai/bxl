import { db } from '@repo/db';
import { sprite, titleTag } from '@repo/db/schema';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { tagPendingTitles } from '#features/sprite/tagging';
import * as tagger from '#lib/title-tagger';
import { createSpriteRow, createUser } from '#tests/helpers/db';

// Another company's model, and a paid one: its answers are written here.
vi.mock('#lib/title-tagger', { spy: true });

const tagTitles = vi.mocked(tagger.tagTitles);

beforeEach(() => {
  tagTitles
    .mockReset()
    .mockImplementation((titles) => Promise.resolve(titles.map(() => [])));
});

const stored = async () =>
  Object.fromEntries(
    (await db.select().from(titleTag)).map(({ titleKey, tags }) => [
      titleKey,
      tags,
    ]),
  );

describe('tagPendingTitles', () => {
  it('asks once about a title, however many sprites carry it', async () => {
    const author = await createUser();
    await createSpriteRow({ authorId: author.id, title: 'Mégot' });
    await createSpriteRow({ authorId: author.id, title: 'megot' });
    tagTitles.mockResolvedValue([['Cigarette butt', 'mégot', 'clope', '…']]);

    expect(await tagPendingTitles()).toBe(1);
    expect(await tagPendingTitles()).toBe(0);

    expect(tagTitles).toHaveBeenCalledTimes(1);
    expect(await stored()).toEqual({ megot: 'cigarette-butt clope' });
  });

  it('sends no draft, no banned title, and none that folds to nothing', async () => {
    const author = await createUser();
    await createSpriteRow({ authorId: author.id, status: 'draft' });
    const banned = await createSpriteRow({ authorId: author.id });
    await db
      .update(sprite)
      .set({ bannedAt: new Date() })
      .where(eq(sprite.id, banned.id));
    await createSpriteRow({ authorId: author.id, title: '🍓' });

    expect(await tagPendingTitles()).toBe(0);
    expect(tagTitles).not.toHaveBeenCalled();
  });

  it('asks again once the question changed', async () => {
    const author = await createUser();
    await createSpriteRow({ authorId: author.id, title: 'Clope' });
    await db
      .insert(titleTag)
      .values({ titleKey: 'clope', tags: 'old', version: 'before' });
    tagTitles.mockResolvedValue([['cigarette']]);

    expect(await tagPendingTitles()).toBe(1);
    expect(await stored()).toEqual({ clope: 'cigarette' });
  });

  it('isolates the title that spoils a batch, and goes on without it', async () => {
    const author = await createUser();
    for (const title of ['Un', 'Deux', 'Trois', 'Maudit', 'Cinq']) {
      await createSpriteRow({ authorId: author.id, title });
    }
    tagTitles.mockImplementation((titles) =>
      Promise.resolve(
        titles.includes('Maudit') ? null : titles.map(() => ['mot']),
      ),
    );

    expect(await tagPendingTitles()).toBe(5);
    expect(await stored()).toEqual({
      un: 'mot',
      deux: 'mot',
      trois: 'mot',
      maudit: '',
      cinq: 'mot',
    });
    expect(await tagPendingTitles()).toBe(0);
  });

  it('leaves the queue as it was when the service fails', async () => {
    const author = await createUser();
    await createSpriteRow({ authorId: author.id });
    tagTitles.mockRejectedValueOnce(new Error('no credit'));

    await expect(tagPendingTitles()).rejects.toThrow('no credit');
    expect(await tagPendingTitles()).toBe(1);
  });
});
