import { db } from '@repo/db';
import { notification, sprite } from '@repo/db/schema';
import { SPRITE_PUBLISHED } from '@repo/contract/sprite';
import { eq, isNull } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createSpriteRow, createUser, testPixels } from '#tests/helpers/db';

/**
 * A sprite with nobody behind it — the shape `@repo/import` writes for the
 * drawings this gallery inherited from the version before it.
 *
 * The whole read path used to reach `user` through an inner join, which would
 * have dropped every one of these out of the feed, the search, the count above
 * the grid and the page behind the address. So this file is less about the
 * import than about the joins it made necessary: every one of them is a place
 * where an authorless row could silently stop existing.
 */
const authorless = () => createSpriteRow({ authorId: null });

const ids = (page: { items: { id: string }[] }) =>
  page.items.map((item) => item.id);

describe('a sprite with no author', () => {
  it('stands in the feed like any other', async () => {
    const row = await authorless();

    const feed = await caller().sprite.list({ limit: 50 });

    expect(ids(feed)).toContain(row.id);
  });

  it('is counted by the line above that feed', async () => {
    // Read before and after rather than compared to a constant: the suite shares
    // one database, and what this asserts is that the count moved by the row —
    // the number and the grid under it come from two queries, and an inner join
    // in either one is exactly the drift that would not show up as an error.
    const before = await caller().sprite.count({});
    await authorless();
    const after = await caller().sprite.count({});

    expect(after.total).toBe(before.total + 1);
  });

  it('carries no byline rather than an invented one', async () => {
    const row = await authorless();

    const found = await caller().sprite.bySlug({ slug: row.slug });

    // Null on the whole object: the name is not ours to make up, and the
    // browser reads this as `sprite.card.bylineUnknown` — see `toSpriteItem`.
    expect(found.author).toBeNull();
  });

  it('is found by the search, which reads the same query', async () => {
    const row = await createSpriteRow({
      authorId: null,
      title: 'Château fort',
      slug: 'chateau-fort',
    });

    const found = await caller().sprite.list({ limit: 50, q: 'chateau' });

    expect(ids(found)).toContain(row.id);
  });

  it('takes a like, and tells nobody', async () => {
    const reader = await createUser();
    const row = await authorless();

    const result = await caller(sessionFor(reader)).sprite.like({ id: row.id });

    // The counter moves — the feed ranks this row by it like any other. What is
    // missing is only the bell at the other end.
    expect(result).toMatchObject({ likeCount: 1, likedByMe: true });
    expect(
      await db.select().from(notification).where(eq(notification.type, 'like')),
    ).toHaveLength(0);
  });

  it('can be drawn out of, and the parentage is still recorded', async () => {
    const drawer = await createUser();
    const parent = await authorless();

    const fork = await caller(sessionFor(drawer)).sprite.create({
      title: 'Drawn from an orphan',
      pixels: testPixels(),
      category: 'objects',
      status: SPRITE_PUBLISHED,
      forkedFrom: parent.id,
    });

    const [row] = await db
      .select({ forkedFromId: sprite.forkedFromId })
      .from(sprite)
      .where(eq(sprite.id, fork.id))
      .limit(1);

    // The lineage is a fact about the drawing, not about the author — so it
    // survives the author being absent, and the count under the parent's fiche
    // reads it off this column rather than off a notification.
    expect(row?.forkedFromId).toBe(parent.id);
    expect(
      await db.select().from(notification).where(eq(notification.type, 'fork')),
    ).toHaveLength(0);
  });

  it('belongs to nobody, so nobody may edit it', async () => {
    const stranger = await createUser();
    const row = await authorless();

    await expect(
      caller(sessionFor(stranger)).sprite.update({
        id: row.id,
        title: 'Mine now',
        category: 'objects',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('is only ever hidden by its own ban, an account being closed reaching none of them', async () => {
    const moderator = await createUser({ role: 'moderator' });
    const row = await authorless();

    await caller(sessionFor(moderator)).moderation.banSprite({ id: row.id });

    // Gone for a visitor…
    expect(ids(await caller().sprite.list({ limit: 50 }))).not.toContain(
      row.id,
    );
    // …and still there for the moderator who took it out, which is the whole of
    // what `readableSprites` does with `user.banned_at is null` when there is no
    // `user` row to read it from.
    expect(
      ids(await caller(sessionFor(moderator)).sprite.list({ limit: 50 })),
    ).toContain(row.id);
  });

  it('is written as null rather than left to a default', async () => {
    await authorless();

    const rows = await db
      .select({ id: sprite.id })
      .from(sprite)
      .where(isNull(sprite.authorId));

    expect(rows.length).toBeGreaterThan(0);
  });
});
