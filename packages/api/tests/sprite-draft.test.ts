import { db } from '@repo/db';
import { sprite } from '@repo/db/schema';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createSpriteRow, createUser } from '#tests/helpers/db';

/** The drawing two authors both want, one of them quietly. */
const GHOST =
  '--1111--' +
  '-111111-' +
  '11011011' +
  '11111111' +
  '11111111' +
  '11111111' +
  '11111111' +
  '1-11-11-';

const ids = (page: { items: { id: string }[] }) =>
  page.items.map((item) => item.id);

describe('a draft and the public feed', () => {
  it('is kept out of it, even for its own author', async () => {
    const author = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    // The author is the one reader who has somewhere else to see it, which is
    // exactly why the feed does not make an exception for them.
    const feed = await caller(sessionFor(author)).sprite.list({ limit: 10 });

    expect(ids(feed)).not.toContain(draft.id);
  });

  it('is kept out of the search, which reads the same query', async () => {
    const author = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      title: 'Château fort',
      slug: 'chateau-fort',
      status: 'draft',
    });

    const found = await caller().sprite.list({ limit: 10, q: 'chateau' });

    expect(ids(found)).not.toContain(draft.id);
  });

  it('stands in its author own gallery, carrying its status', async () => {
    const author = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });
    const published = await createSpriteRow({ authorId: author.id });

    const mine = await caller(sessionFor(author)).profile.sprites({
      handle: author.handle,
      limit: 10,
    });

    // One list rather than a gallery and a private strip beside it. The status
    // travels with the row because it is what the tile fades on.
    expect(ids(mine)).toHaveLength(2);
    expect(ids(mine)).toContain(draft.id);
    expect(ids(mine)).toContain(published.id);
    expect(mine.items.find((item) => item.id === draft.id)?.status).toBe(
      'draft',
    );
  });

  it('is kept out of that gallery for everyone else', async () => {
    const author = await createUser();
    const stranger = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });
    const published = await createSpriteRow({ authorId: author.id });

    // Signed out and signed in as somebody else are one answer: the drawing is
    // its author's until they release it.
    for (const session of [null, sessionFor(stranger)]) {
      const seen = await caller(session).profile.sprites({
        handle: author.handle,
        limit: 10,
      });

      expect(ids(seen)).toEqual([published.id]);
      expect(ids(seen)).not.toContain(draft.id);
    }
  });
});

describe('a draft at its own address', () => {
  it('opens for its author', async () => {
    const author = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    await expect(
      caller(sessionFor(author)).sprite.bySlug({ slug: draft.slug }),
    ).resolves.toMatchObject({ id: draft.id, status: 'draft' });
  });

  it('is not found by a signed-out visitor', async () => {
    const author = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    await expect(
      caller().sprite.bySlug({ slug: draft.slug }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('is not found by anyone else either', async () => {
    const author = await createUser();
    const stranger = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    // The same code as an address nobody claimed: telling a stranger that the
    // sprite exists but is not theirs to read is telling them that it exists.
    await expect(
      caller(sessionFor(stranger)).sprite.bySlug({ slug: draft.slug }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('sprite.create status', () => {
  it('publishes what says nothing about it', async () => {
    const author = await createUser();

    const created = await caller(sessionFor(author)).sprite.create({
      title: 'Fantôme',
      pixels: GHOST,
      category: 'people',
    });

    const [row] = await db
      .select()
      .from(sprite)
      .where(eq(sprite.id, created.id));
    expect(row?.status).toBe('published');
  });

  it('sets aside what the author marked as a draft', async () => {
    const author = await createUser();

    const created = await caller(sessionFor(author)).sprite.create({
      title: 'Fantôme',
      pixels: GHOST,
      category: 'people',
      status: 'draft',
    });

    const feed = await caller().sprite.list({ limit: 10 });
    expect(ids(feed)).not.toContain(created.id);
  });
});

describe('sprite.publish', () => {
  it('puts a draft into the feed', async () => {
    const author = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    await expect(
      caller(sessionFor(author)).sprite.publish({ id: draft.id }),
    ).resolves.toMatchObject({ status: 'published' });

    const feed = await caller().sprite.list({ limit: 10 });
    expect(ids(feed)).toContain(draft.id);
  });

  it('changes nothing when it is sent twice', async () => {
    const author = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });
    const as = caller(sessionFor(author));

    await as.sprite.publish({ id: draft.id });
    const [published] = await db
      .select()
      .from(sprite)
      .where(eq(sprite.id, draft.id));

    // Publishing what is published is nothing at all, which is what makes a
    // retried request harmless — the date included. Were it stamped again, a
    // client that retries would be a way to carry a sprite back to the top of
    // « les plus récents » as often as it liked.
    await expect(as.sprite.publish({ id: draft.id })).resolves.toMatchObject({
      status: 'published',
    });

    const [again] = await db
      .select()
      .from(sprite)
      .where(eq(sprite.id, draft.id));
    expect(again?.createdAt).toEqual(published?.createdAt);
  });

  it('dates the sprite from the moment it appeared, not from the drawing', async () => {
    const author = await createUser();
    // Set aside long enough that the feed's default order is the whole
    // assertion: by the date it was drawn on, this sprite is last.
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
      createdAt: new Date('2020-01-01T10:00:00.000Z'),
    });
    // Dated rather than left to the clock: publishing stamps the row with the
    // moment the test runs, and two rows written in the same millisecond fall
    // back on the id to break the tie — which would decide this by uuid.
    await createSpriteRow({
      authorId: author.id,
      createdAt: new Date('2024-01-01T10:00:00.000Z'),
    });

    await caller(sessionFor(author)).sprite.publish({ id: draft.id });

    // « Les plus récents » is what a reader who says nothing gets, so this is
    // where a sprite published today has to be.
    const feed = await caller().sprite.list({ limit: 10 });
    expect(ids(feed)[0]).toBe(draft.id);
  });

  it('reads a foreign sprite as not found, and leaves it as it was', async () => {
    const author = await createUser();
    const stranger = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    await expect(
      caller(sessionFor(stranger)).sprite.publish({ id: draft.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const [row] = await db.select().from(sprite).where(eq(sprite.id, draft.id));
    expect(row?.status).toBe('draft');
  });
});

describe('a published sprite', () => {
  it('cannot be set aside by an edit, which does not carry a status', async () => {
    const author = await createUser();
    const published = await createSpriteRow({ authorId: author.id });

    // The extra field is not part of `updateSpriteInput`, so zod drops it
    // rather than the service refusing it: the state is unreachable rather than
    // guarded against. Cast, because the type says so first.
    await caller(sessionFor(author)).sprite.update({
      id: published.id,
      title: 'Un titre modifié',
      pixels: published.pixels,
      category: 'symbols',
      status: 'draft',
    } as Parameters<ReturnType<typeof caller>['sprite']['update']>[0]);

    const [row] = await db
      .select()
      .from(sprite)
      .where(eq(sprite.id, published.id));
    expect(row?.status).toBe('published');
    expect(row?.title).toBe('Un titre modifié');
  });
});

describe('voting on a draft', () => {
  it('is refused, and moves no counter', async () => {
    const author = await createUser();
    const reader = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    await expect(
      caller(sessionFor(reader)).sprite.like({ id: draft.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const [row] = await db.select().from(sprite).where(eq(sprite.id, draft.id));
    expect(row?.likeCount).toBe(0);
  });

  it('is refused in the other direction too — there is no vote to withdraw', async () => {
    const author = await createUser();
    const reader = await createUser();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    await expect(
      caller(sessionFor(reader)).sprite.unlike({ id: draft.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
