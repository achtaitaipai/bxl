import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import {
  createModerator,
  createSpriteRow,
  createUser,
} from '#tests/helpers/db';

const ids = (page: { items: { id: string }[] }) =>
  page.items.map((item) => item.id);

/** Draws a sprite, then has a moderator take it out of the world. */
async function bannedSprite(overrides: Record<string, unknown> = {}) {
  const author = await createUser();
  const moderator = await createModerator();
  const sprite = await createSpriteRow({ authorId: author.id, ...overrides });

  await caller(sessionFor(moderator)).moderation.banSprite({ id: sprite.id });

  return { author, moderator, sprite };
}

describe('a banned sprite and the gallery', () => {
  it('leaves the feed, the search and the count together', async () => {
    const { sprite } = await bannedSprite({
      title: 'Château fort',
      slug: 'chateau-fort',
    });

    const feed = await caller().sprite.list({ limit: 20 });
    const found = await caller().sprite.search({ limit: 20, q: 'chateau' });
    const total = await caller().sprite.count({});

    expect(ids(feed)).not.toContain(sprite.id);
    expect(ids(found)).not.toContain(sprite.id);
    // The number above the grid has to be the number of rows in it — the rule
    // `countSprites` and `querySprites` share `readerFilters` for.
    expect(total.total).toBe(feed.items.length);
  });

  it('answers 404 at its own address, to its own author', async () => {
    const { author, sprite } = await bannedSprite();

    // The point of the whole feature, and the case a misplaced `or` breaks: the
    // draft branch must not hand an author back what a moderator has taken.
    await expect(
      caller(sessionFor(author)).sprite.bySlug({ slug: sprite.slug }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('is out of its author’s own gallery, and of their profile’s count', async () => {
    const { author, sprite } = await bannedSprite();

    const tab = await caller(sessionFor(author)).profile.sprites({
      handle: author.handle,
      limit: 20,
    });
    const profile = await caller(sessionFor(author)).profile.byHandle({
      handle: author.handle,
    });

    expect(ids(tab)).not.toContain(sprite.id);
    expect(profile.spriteCount).toBe(0);
  });

  it('is still there for a moderator, marked, and counted', async () => {
    const { moderator, sprite } = await bannedSprite();

    const seen = await caller(sessionFor(moderator)).sprite.bySlug({
      slug: sprite.slug,
    });
    const feed = await caller(sessionFor(moderator)).sprite.list({ limit: 20 });
    const total = await caller(sessionFor(moderator)).sprite.count({});

    expect(seen.banned).toBe('sprite');
    expect(ids(feed)).toContain(sprite.id);
    expect(total.total).toBe(feed.items.length);
  });

  it('does not open a stranger’s draft to that moderator as well', async () => {
    // The ban gate lifts; the draft gate does not. Two rules, and a moderator
    // is an exception to exactly one of them.
    const author = await createUser();
    const moderator = await createModerator();
    const draft = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    await expect(
      caller(sessionFor(moderator)).sprite.bySlug({ slug: draft.slug }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses every gesture its author could aim at it', async () => {
    const { author, sprite } = await bannedSprite();
    const asAuthor = caller(sessionFor(author));

    // Thunks rather than promises: an array of calls is an array of rejections
    // already in flight, and the ones the loop has not reached yet are
    // unhandled.
    for (const attempt of [
      () => asAuthor.sprite.byId({ id: sprite.id }),
      () =>
        asAuthor.sprite.update({
          id: sprite.id,
          title: 'Renamed',
          category: 'objects',
        }),
      () => asAuthor.sprite.remove({ id: sprite.id }),
      () => asAuthor.profile.setAvatar({ spriteId: sprite.id }),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
  });

  it('cannot be liked, by anybody, including a moderator', async () => {
    const { moderator, sprite } = await bannedSprite();
    const reader = await createUser();

    await expect(
      caller(sessionFor(reader)).sprite.like({ id: sprite.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    // Shown the drawing to judge it is not the same as being able to vote on
    // it: `like_count` is the feed's ranking.
    await expect(
      caller(sessionFor(moderator)).sprite.like({ id: sprite.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('keeps its drawing claimed, so nobody redraws their way round the ban', async () => {
    const { sprite } = await bannedSprite();
    const other = await createUser();

    await expect(
      caller(sessionFor(other)).sprite.create({
        title: 'The same thing',
        pixels: sprite.pixels,
        category: 'objects',
        status: 'published',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('comes back whole when it is unbanned', async () => {
    const { author, moderator, sprite } = await bannedSprite();

    await caller(sessionFor(moderator)).moderation.unbanSprite({
      id: sprite.id,
    });

    const seen = await caller().sprite.bySlug({ slug: sprite.slug });
    const feed = await caller().sprite.list({ limit: 20 });

    expect(seen.banned).toBeNull();
    expect(ids(feed)).toContain(sprite.id);
    await expect(
      caller(sessionFor(author)).sprite.byId({ id: sprite.id }),
    ).resolves.toMatchObject({ id: sprite.id });
  });

  it('is not an edit: `updated_at` does not move under a ban', async () => {
    const author = await createUser();
    const moderator = await createModerator();
    const sprite = await createSpriteRow({ authorId: author.id });
    const before = await caller(sessionFor(author)).sprite.byId({
      id: sprite.id,
    });

    await caller(sessionFor(moderator)).moderation.banSprite({ id: sprite.id });
    await caller(sessionFor(moderator)).moderation.unbanSprite({
      id: sprite.id,
    });

    const after = await caller(sessionFor(author)).sprite.byId({
      id: sprite.id,
    });

    expect(after).toEqual(before);
  });
});

describe('a banned sprite and what hangs off it', () => {
  it('leaves the fork count and the fork list together', async () => {
    const parentAuthor = await createUser();
    const forkAuthor = await createUser();
    const moderator = await createModerator();
    const parent = await createSpriteRow({ authorId: parentAuthor.id });
    const fork = await createSpriteRow({
      authorId: forkAuthor.id,
      forkedFromId: parent.id,
    });

    await caller(sessionFor(moderator)).moderation.banSprite({ id: fork.id });

    const page = await caller().sprite.bySlug({ slug: parent.slug });
    const forks = await caller().sprite.forks({ id: parent.id, limit: 20 });

    expect(page.forkCount).toBe(0);
    expect(ids(forks)).not.toContain(fork.id);
  });

  it('takes its own two lists with it', async () => {
    const { sprite } = await bannedSprite();

    for (const attempt of [
      () => caller().sprite.likers({ id: sprite.id, limit: 20 }),
      () => caller().sprite.forks({ id: sprite.id, limit: 20 }),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
  });

  it('stops being a face when it was somebody’s avatar', async () => {
    const author = await createUser();
    const moderator = await createModerator();
    const face = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(author)).profile.setAvatar({ spriteId: face.id });
    await caller(sessionFor(moderator)).moderation.banSprite({ id: face.id });

    const profile = await caller().profile.byHandle({ handle: author.handle });

    // Degraded to the generated drawing rather than to a hole — the fallback
    // `toProfileAvatar` was written for.
    expect(profile.avatar.pixels).toBeNull();
    expect(profile.avatar.seed).toBe(author.avatarSeed);
  });

  it('takes the notifications that name it out of the panel and the bell', async () => {
    const author = await createUser();
    const liker = await createUser();
    const moderator = await createModerator();
    const sprite = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(liker)).sprite.like({ id: sprite.id });
    await expect(
      caller(sessionFor(author)).notification.unopened(),
    ).resolves.toMatchObject({ count: 1 });

    await caller(sessionFor(moderator)).moderation.banSprite({ id: sprite.id });

    const panel = await caller(sessionFor(author)).notification.list({
      limit: 20,
    });
    const bell = await caller(sessionFor(author)).notification.unopened();

    // A line whose address answers 404 is a line nobody can follow — and the
    // bell has to count what the panel will show.
    expect(panel.items).toHaveLength(0);
    expect(bell.count).toBe(0);
  });
});
