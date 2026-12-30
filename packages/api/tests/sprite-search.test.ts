import { db } from '@repo/db';
import { sprite, spriteEmbedding, titleTag } from '@repo/db/schema';
import { SEARCH_MAX_LENGTH } from '@repo/contract/sprite';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { embedPendingSprites } from '#features/sprite/embedding';
import * as client from '#lib/search-client';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createSpriteRow, createUser, testPixels } from '#tests/helpers/db';

// `apps/search` is another process, with a model of several hundred megabytes in
// it. What is tested here is everything around it, so its two answers are
// written by the test — and by default it is simply not there, which is the
// state every environment but production is in.
vi.mock('#lib/search-client', { spy: true });

const understandQuery = vi.mocked(client.understandQuery);
const searchModel = vi.mocked(client.searchModel);
const readSprites = vi.mocked(client.readSprites);

beforeEach(() => {
  understandQuery.mockReset().mockResolvedValue(null);
  searchModel.mockReset();
  readSprites.mockReset();
});

describe('sprite.search by title', () => {
  /** A sprite under the two names it really has: its title, and its address. */
  const titled = (authorId: string, title: string, slug: string) =>
    createSpriteRow({ authorId, title, slug });

  it('finds an accented title through an unaccented query', async () => {
    const author = await createUser();
    const castle = await titled(author.id, 'Château fort', 'chateau-fort');
    await titled(author.id, 'Chat noir', 'chat-noir');

    // Neither the accent nor the case survives on either side — which is the
    // whole reason the match is made against a folded key rather than the title.
    const { items } = await caller().sprite.search({
      limit: 50,
      q: 'CHATEAU',
    });

    expect(items.map((item) => item.id)).toEqual([castle.id]);
  });

  it('matches anywhere in the title, not only at its start', async () => {
    const author = await createUser();
    const castle = await titled(author.id, 'Château fort', 'chateau-fort');

    const { items } = await caller().sprite.search({ limit: 50, q: 'fort' });

    expect(items.map((item) => item.id)).toEqual([castle.id]);
  });

  it('follows a rename to the new title and lets go of the old one', async () => {
    const author = await createUser();
    const as = caller(sessionFor(author));
    const created = await as.sprite.create({
      title: 'Château fort',
      pixels: testPixels(),
      category: 'objects',
    });

    await as.sprite.update({
      id: created.id,
      title: 'Donjon',
      category: 'objects',
    });

    // The slug is still `chateau-fort` — it is an address, and stays put —
    // which is exactly why the search cannot be made against it.
    const renamed = await caller().sprite.search({ limit: 50, q: 'donjon' });
    const former = await caller().sprite.search({ limit: 50, q: 'chateau' });

    expect(renamed.items.map((item) => item.id)).toEqual([created.id]);
    expect(former.items).toEqual([]);
  });

  it('answers an empty feed when nothing matches', async () => {
    const author = await createUser();
    await titled(author.id, 'Château fort', 'chateau-fort');

    await expect(
      caller().sprite.search({ limit: 50, q: 'licorne' }),
    ).resolves.toEqual({
      items: [],
      nextCursor: null,
      total: 0,
      corrected: null,
    });
  });

  it('narrows within the category rather than replacing it', async () => {
    const author = await createUser();
    const tile = await createSpriteRow({
      authorId: author.id,
      title: 'Mur de pierre',
      slug: 'mur-de-pierre',
      category: 'tiles',
    });
    // Same word, other category: the two filters have to compose.
    await createSpriteRow({
      authorId: author.id,
      title: 'Mur du son',
      slug: 'mur-du-son',
      category: 'objects',
    });

    const { items } = await caller().sprite.search({
      limit: 50,
      q: 'mur',
      category: 'tiles',
    });

    expect(items.map((item) => item.id)).toEqual([tile.id]);
  });

  it('finds a title by its tags with no service to ask', async () => {
    const author = await createUser();
    await titled(author.id, 'Megot', 'megot');
    await db
      .insert(titleTag)
      .values({ titleKey: 'megot', tags: 'cigarette-butt', version: 'test' });

    const { items } = await caller().sprite.search({ q: 'cigarette' });

    expect(items.map(({ title }) => title)).toEqual(['Megot']);
  });

  it('answers nothing to punctuation, which asks for nothing', async () => {
    const author = await createUser();
    await titled(author.id, 'Château fort', 'chateau-fort');

    const { items, total } = await caller().sprite.search({ q: '!!!' });

    expect(items).toEqual([]);
    expect(total).toBe(0);
  });

  it('refuses a query longer than any title', async () => {
    await expect(
      caller().sprite.search({
        limit: 10,
        q: 'a'.repeat(SEARCH_MAX_LENGTH + 1),
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('walks a narrowed feed exactly once when paginated', async () => {
    const author = await createUser();
    const matching = [
      await titled(author.id, 'Chat un', 'chat-un'),
      await titled(author.id, 'Chat deux', 'chat-deux'),
      await titled(author.id, 'Chat trois', 'chat-trois'),
    ];
    await titled(author.id, 'Licorne', 'licorne');

    const seen: string[] = [];
    let cursor: string | undefined;

    do {
      const page = await caller().sprite.search({
        limit: 2,
        q: 'chat',
        cursor,
      });
      seen.push(...page.items.map((item) => item.id));
      cursor = page.nextCursor ?? undefined;
      expect(seen.length).toBeLessThanOrEqual(matching.length);
    } while (cursor);

    // The filter narrows the feed; the cursor still walks what is left of it.
    expect([...seen].sort()).toEqual(matching.map((row) => row.id).sort());
  });
});

const MODEL = 'test/1';

/** The model in two numbers: how much of an animal, how much of a vehicle. */
const vector = (animal: number, vehicle: number) =>
  Float32Array.from([animal, vehicle]);

/** The service understands every query as this. */
const understands = (
  answer: Partial<client.Understood> & { vector: Float32Array },
) =>
  understandQuery.mockImplementation(({ q }) =>
    Promise.resolve({ model: MODEL, used: q, known: true, ...answer }),
  );

async function embedded(
  authorId: string,
  title: string,
  floats: Float32Array,
  {
    bias = 0,
    model = MODEL,
    named = vector(0, 0),
  }: { bias?: number; model?: string; named?: Float32Array } = {},
) {
  const row = await createSpriteRow({ authorId, title });
  await db.insert(spriteEmbedding).values({
    spriteId: row.id,
    vector: Buffer.from(floats.buffer),
    bias,
    titleVector: Buffer.from(named.buffer),
    titleBias: 0,
    title,
    model,
    embeddedAt: new Date(),
  });
  return row;
}

const tagged = (titleKey: string, tags: string) =>
  db.insert(titleTag).values({ titleKey, tags, version: 'test' });

const titles = (items: { title: string }[]) => items.map(({ title }) => title);

// Every query below is a different word: the service remembers what it was
// answered, for as long as this process lives.
describe('sprite.search by meaning', () => {
  it('puts the title first, then what looks like it, best first', async () => {
    const author = await createUser();
    await embedded(author.id, 'Minou', vector(3, 0));
    await embedded(author.id, 'Félin', vector(5, 0));
    await embedded(author.id, 'Camion', vector(0, 9));
    await embedded(author.id, 'Chat', vector(2, 0));
    understands({ vector: vector(1, 0) });

    const { items, total } = await caller().sprite.search({ q: 'chat' });

    expect(titles(items)).toEqual(['Chat', 'Félin', 'Minou']);
    expect(total).toBe(3);
  });

  it('ranks a title that only contains the query by its looks', async () => {
    const author = await createUser();
    await embedded(author.id, 'Grandma would love', vector(0, 0));
    await embedded(author.id, 'Heart', vector(5, 0));
    await embedded(author.id, 'Love tank', vector(3, 0));
    await embedded(author.id, 'Love', vector(2, 0));
    understands({ vector: vector(1, 0) });

    const { items } = await caller().sprite.search({ q: 'love' });

    expect(titles(items)).toEqual([
      'Love',
      'Heart',
      'Love tank',
      'Grandma would love',
    ]);
  });

  it('counts the title, for less than the drawing', async () => {
    const author = await createUser();
    const none = vector(0, 0);
    await embedded(author.id, 'Bien nommé', none, { named: vector(4, 0) });
    await embedded(author.id, 'Bien dessiné', vector(4, 0));
    await embedded(author.id, 'Les deux', vector(4, 0), {
      named: vector(4, 0),
    });
    understands({ vector: vector(1, 0) });

    const { items } = await caller().sprite.search({ q: 'ocelot' });

    expect(titles(items)).toEqual(['Les deux', 'Bien dessiné', 'Bien nommé']);
  });

  it('finds a title by its tags, ahead of what looks a little like them', async () => {
    const author = await createUser();
    await embedded(author.id, 'Megot', vector(1, 0));
    await embedded(author.id, 'Marteau', vector(3, 0));
    await embedded(author.id, 'Briquet', vector(6, 0));
    await embedded(author.id, 'Camion', vector(0, 9));
    await tagged('megot', 'cigarette-butt clope');
    understands({ vector: vector(1, 0) });

    const { items } = await caller().sprite.search({ q: 'cigarettes' });

    expect(titles(items)).toEqual(['Briquet', 'Megot', 'Marteau']);
    // Known to the spelling as well, which would change the word otherwise.
    expect(understandQuery.mock.lastCall?.[0].titleWords).toContain('clope');
  });

  it('takes the bias off, so what looks like everything ranks last', async () => {
    const author = await createUser();
    await embedded(author.id, 'Carré', vector(9, 0), { bias: 7 });
    await embedded(author.id, 'Félin', vector(3, 0));
    understands({ vector: vector(1, 0) });

    const { items } = await caller().sprite.search({ q: 'cat' });

    expect(titles(items)).toEqual(['Félin', 'Carré']);
  });

  it('keeps half a word for last when the query is a real one', async () => {
    const author = await createUser();
    await embedded(author.id, 'Châtaigne', vector(0, 0));
    await embedded(author.id, 'Félin', vector(3, 0));
    understands({ vector: vector(1, 0) });

    const { items } = await caller().sprite.search({ q: 'chat ' });

    expect(items.map(({ title }) => title)).toEqual(['Félin', 'Châtaigne']);
  });

  it('…and first when it is a word still being typed', async () => {
    const author = await createUser();
    await embedded(author.id, 'Châtaigne', vector(0, 0));
    await embedded(author.id, 'Félin', vector(3, 0));
    understands({ vector: vector(1, 0), known: false });

    const { items } = await caller().sprite.search({ q: 'chatai' });

    expect(titles(items)).toEqual(['Châtaigne', 'Félin']);
  });

  it('says what it searched for instead, and matches titles on that', async () => {
    const author = await createUser();
    await createSpriteRow({ authorId: author.id, title: 'Drapeau' });
    understands({ used: 'drapeau', vector: vector(0, 0) });

    const { items, corrected } = await caller().sprite.search({ q: 'drapeu' });

    expect(corrected).toBe('drapeau');
    expect(titles(items)).toEqual(['Drapeau']);
  });

  it('passes on the words of the titles, and the refusal to correct', async () => {
    const author = await createUser();
    await createSpriteRow({ authorId: author.id, title: 'Gribouy le héros' });
    await caller().sprite.search({ q: 'gribouy', exact: true });

    expect(understandQuery).toHaveBeenCalledWith({
      q: 'gribouy',
      exact: true,
      titleWords: ['gribouy', 'le', 'heros'],
    });
  });

  it('ignores a vector another model wrote', async () => {
    const author = await createUser();
    await embedded(author.id, 'Félin', vector(9, 0), { model: 'test/0' });
    understands({ vector: vector(1, 0) });

    const { items } = await caller().sprite.search({ q: 'tiger' });

    expect(items).toEqual([]);
  });

  it('narrows to a category, and leaves drafts and bans out', async () => {
    const author = await createUser();
    const people = await embedded(author.id, 'Un', vector(3, 0));
    const draft = await embedded(author.id, 'Deux', vector(3, 0));
    const banned = await embedded(author.id, 'Trois', vector(3, 0));
    await embedded(author.id, 'Quatre', vector(3, 0));
    const set = (id: string, values: Partial<typeof sprite.$inferInsert>) =>
      db.update(sprite).set(values).where(eq(sprite.id, id));
    await set(people.id, { category: 'people' });
    await set(draft.id, { status: 'draft' });
    await set(banned.id, { bannedAt: new Date() });
    understands({ vector: vector(1, 0) });

    const all = await caller().sprite.search({ q: 'lion' });
    const narrowed = await caller().sprite.search({
      q: 'lion',
      category: 'people',
    });

    expect(all.items.map(({ title }) => title).sort()).toEqual([
      'Quatre',
      'Un',
    ]);
    expect(narrowed.items.map(({ title }) => title)).toEqual(['Un']);
    expect(narrowed.total).toBe(1);
  });

  it('reads the same matches in one of the feed’s orders', async () => {
    const author = await createUser();
    const low = await embedded(author.id, 'Bas', vector(9, 0));
    const high = await embedded(author.id, 'Haut', vector(3, 0));
    await embedded(author.id, 'Camion', vector(0, 9));
    await db.update(sprite).set({ likeCount: 5 }).where(eq(sprite.id, high.id));
    understands({ vector: vector(1, 0) });

    const { items } = await caller().sprite.search({
      q: 'panther',
      sort: 'likes',
    });

    expect(items.map(({ id }) => id)).toEqual([high.id, low.id]);
  });

  it('finishes a list on the ranking it was begun on', async () => {
    const author = await createUser();
    await embedded(author.id, 'Puma un', vector(1, 0));
    await embedded(author.id, 'Puma deux', vector(9, 0));
    await embedded(author.id, 'Puma trois', vector(5, 0));

    // The service is away for the first page, and back for the second.
    const first = await caller().sprite.search({ q: 'puma', limit: 2 });
    understands({ vector: vector(1, 0) });
    const second = await caller().sprite.search({
      q: 'puma',
      limit: 2,
      cursor: first.nextCursor ?? undefined,
    });

    const ids = [...first.items, ...second.items].map(({ id }) => id);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toHaveLength(3);
  });

  it('has a page asked for again when the service left meanwhile', async () => {
    const author = await createUser();
    const { id } = await embedded(author.id, 'Lynx', vector(5, 0));

    await expect(
      caller().sprite.search({ q: 'lynx', cursor: `1|${id}|meaning` }),
    ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
  });

  it('makes nothing of a second space', async () => {
    understands({ vector: vector(1, 0) });

    const { corrected } = await caller().sprite.search({ q: 'gros  minou' });

    expect(corrected).toBeNull();
  });

  it('refuses a cursor that is not one', async () => {
    for (const cursor of ['nope', '1|nope', '-1|x']) {
      await expect(
        caller().sprite.search({ q: 'jaguar', cursor }),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    }
  });
});

describe('embedPendingSprites', () => {
  const reading = {
    drawing: { vector: Buffer.from(vector(1, 1).buffer), bias: 0.5 },
    title: { vector: Buffer.from(vector(1, 0).buffer), bias: 0.5 },
  };

  beforeEach(() => {
    searchModel.mockResolvedValue(MODEL);
    readSprites.mockImplementation((sprites) =>
      Promise.resolve({
        model: MODEL,
        vectors: sprites.map(() => reading),
      }),
    );
  });

  it('reads what is published, once', async () => {
    const author = await createUser();
    for (let index = 0; index < 40; index += 1) {
      await createSpriteRow({ authorId: author.id });
    }
    await createSpriteRow({ authorId: author.id, status: 'draft' });

    // More than one batch, which is what a gallery being read for the first
    // time looks like.
    expect(await embedPendingSprites()).toBe(40);
    expect(readSprites).toHaveBeenCalledTimes(2);
    expect(await db.$count(spriteEmbedding)).toBe(40);
    expect(await embedPendingSprites()).toBe(0);
  });

  it('reads a sprite again once renamed, or once the model changed', async () => {
    const author = await createUser();
    const as = caller(sessionFor(author));
    const { id } = await as.sprite.create({
      title: 'Château',
      pixels: testPixels(),
      category: 'objects',
    });
    await embedPendingSprites();

    await as.sprite.update({ id, title: 'Donjon', category: 'objects' });
    expect(await embedPendingSprites()).toBe(1);

    searchModel.mockResolvedValue('test/2');
    readSprites.mockResolvedValueOnce({
      model: 'test/2',
      vectors: [reading],
    });
    expect(await embedPendingSprites()).toBe(1);

    const rows = await db.select().from(spriteEmbedding);
    expect(rows).toMatchObject([{ title: 'Donjon', model: 'test/2' }]);
  });

  it('writes nothing for a sprite deleted while it was being read', async () => {
    const author = await createUser();
    const { id } = await createSpriteRow({ authorId: author.id });
    readSprites.mockImplementationOnce(async (sprites) => {
      await db.delete(sprite).where(eq(sprite.id, id));
      return {
        model: MODEL,
        vectors: sprites.map(() => reading),
      };
    });

    await embedPendingSprites();

    expect(await db.$count(spriteEmbedding)).toBe(0);
  });

  it('leaves the queue as it was when the service fails', async () => {
    const author = await createUser();
    await createSpriteRow({ authorId: author.id });
    readSprites.mockRejectedValueOnce(new Error('killed'));

    await expect(embedPendingSprites()).rejects.toThrow('killed');
    expect(await embedPendingSprites()).toBe(1);
  });
});
