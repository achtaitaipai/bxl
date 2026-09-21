import { db } from '@repo/db';
import { dailyReferrer, spriteLike } from '@repo/db/schema';
import { SPRITE_CATEGORIES, SPRITE_DRAFT } from '@repo/contract/sprite';
import {
  REFERRER_HOST_MAX,
  referrerHost,
  statsDay,
} from '@repo/contract/stats';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import {
  createModerator,
  createSpriteRow,
  createUser,
} from '#tests/helpers/db';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Noon UTC `n` days ago: far enough from either midnight to stay on its day. */
function daysAgo(n: number): Date {
  const date = new Date(Date.now() - n * DAY_MS);
  date.setUTCHours(12, 0, 0, 0);
  return date;
}

/** A like from somebody new — the primary key allows one per account. */
async function like(spriteId: string, when: Date) {
  const liker = await createUser();

  await db
    .insert(spriteLike)
    .values({ spriteId, userId: liker.id, createdAt: when });
}

describe('who may read the stats', () => {
  it('turns away a visitor with no session', async () => {
    await expect(caller().stats.daily({ days: 7 })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  });

  it('turns away somebody signed in who is not a moderator', async () => {
    const stats = caller(sessionFor(await createUser())).stats;

    for (const read of [
      () => stats.daily({ days: 7 }),
      () => stats.totals(),
      () => stats.categories({ days: 7 }),
      () => stats.topSprites({ days: 7 }),
      () => stats.referrers({ days: 7 }),
    ]) {
      await expect(read()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
  });

  it('answers a moderator with one entry per day, today last', async () => {
    const moderator = await createModerator();

    const { entries: days } = await caller(sessionFor(moderator)).stats.daily({
      days: 7,
    });

    expect(days).toHaveLength(7);
    expect(days.at(-1)?.day).toBe(statsDay());
    expect(days[0]?.day).toBe(statsDay(daysAgo(6)));
  });
});

describe('what the days count', () => {
  it('files each row under the UTC day it was written', async () => {
    const moderator = await createModerator({ createdAt: daysAgo(20) });
    const author = await createUser({ createdAt: daysAgo(3) });
    const liked = await createSpriteRow({
      authorId: author.id,
      createdAt: daysAgo(3),
    });
    await createSpriteRow({ authorId: author.id, createdAt: daysAgo(3) });
    await db.insert(spriteLike).values({
      spriteId: liked.id,
      userId: moderator.id,
      createdAt: daysAgo(1),
    });

    const { entries: days } = await caller(sessionFor(moderator)).stats.daily({
      days: 7,
    });
    const on = (n: number) =>
      days.find((entry) => entry.day === statsDay(daysAgo(n)));

    expect(on(3)).toMatchObject({ sprites: 2, likes: 0, accounts: 1 });
    expect(on(1)).toMatchObject({ sprites: 0, likes: 1, accounts: 0 });
    // Twenty days back is outside a week: the moderator is not counted at all.
    expect(days.reduce((sum, entry) => sum + entry.accounts, 0)).toBe(1);
  });

  it('leaves out drafts and guests', async () => {
    const moderator = await createModerator({ createdAt: daysAgo(20) });
    const guest = await createUser({ isAnonymous: true });
    await createSpriteRow({ authorId: guest.id, status: SPRITE_DRAFT });

    const { entries: days } = await caller(sessionFor(moderator)).stats.daily({
      days: 7,
    });

    expect(days.at(-1)).toMatchObject({ sprites: 0, authors: 0, accounts: 0 });
  });

  it('counts each author once, however much they published', async () => {
    const moderator = await createModerator();
    const prolific = await createUser();
    const occasional = await createUser();
    await createSpriteRow({ authorId: prolific.id });
    await createSpriteRow({ authorId: prolific.id });
    await createSpriteRow({ authorId: occasional.id });
    // A drawing with nobody behind it adds a sprite and no author.
    await createSpriteRow({ authorId: null });

    const { entries: days } = await caller(sessionFor(moderator)).stats.daily({
      days: 7,
    });

    expect(days.at(-1)).toMatchObject({ sprites: 4, authors: 2 });
  });

  it('counts a visit per call, and the returning ones apart', async () => {
    const moderator = await createModerator();

    await caller().stats.recordVisit({ returning: false });
    await caller(sessionFor(moderator)).stats.recordVisit({ returning: true });

    const { entries: days } = await caller(sessionFor(moderator)).stats.daily({
      days: 7,
    });

    expect(days.at(-1)).toMatchObject({ visits: 2, returningVisits: 1 });
    expect(days.slice(0, -1).every((entry) => entry.visits === 0)).toBe(true);
  });
});

describe('what the period adds up to', () => {
  it('totals everything since the beginning, under the same rules', async () => {
    const moderator = await createModerator({ createdAt: daysAgo(400) });
    await createUser({ isAnonymous: true });
    const author = await createUser({ createdAt: daysAgo(200) });
    const old = await createSpriteRow({
      authorId: author.id,
      createdAt: daysAgo(200),
    });
    await createSpriteRow({ authorId: author.id, status: SPRITE_DRAFT });
    await like(old.id, daysAgo(150));

    const totals = await caller(sessionFor(moderator)).stats.totals();

    // The moderator, the author and the liker — not the guest.
    expect(totals).toEqual({ accounts: 3, sprites: 1, likes: 1 });
  });

  it('counts an author once over the range, whatever the days say', async () => {
    const moderator = await createModerator();
    const author = await createUser();
    await createSpriteRow({ authorId: author.id, createdAt: daysAgo(1) });
    await createSpriteRow({ authorId: author.id, createdAt: daysAgo(3) });
    // Published before the week began: not one of its authors.
    const former = await createUser();
    await createSpriteRow({ authorId: former.id, createdAt: daysAgo(20) });

    const { entries, authors } = await caller(
      sessionFor(moderator),
    ).stats.daily({ days: 7 });

    expect(entries.reduce((sum, entry) => sum + entry.authors, 0)).toBe(2);
    expect(authors).toBe(1);
  });

  it('lists every category, busiest first, within the range', async () => {
    const moderator = await createModerator();
    const author = await createUser();
    await createSpriteRow({ authorId: author.id, category: 'animals-nature' });
    await createSpriteRow({ authorId: author.id, category: 'animals-nature' });
    await createSpriteRow({ authorId: author.id, category: 'people' });
    await createSpriteRow({
      authorId: author.id,
      category: 'people',
      createdAt: daysAgo(20),
    });

    const categories = await caller(sessionFor(moderator)).stats.categories({
      days: 7,
    });

    expect(categories).toHaveLength(SPRITE_CATEGORIES.length);
    expect(categories.slice(0, 2)).toEqual([
      { category: 'animals-nature', sprites: 2 },
      { category: 'people', sprites: 1 },
    ]);
    expect(categories.slice(2).every((entry) => entry.sprites === 0)).toBe(
      true,
    );
  });

  it('ranks sprites by the likes they got within the range', async () => {
    const moderator = await createModerator();
    const author = await createUser();
    const loved = await createSpriteRow({ authorId: author.id });
    // Old, but liked this week: the like is what is dated, not the drawing.
    const rediscovered = await createSpriteRow({
      authorId: author.id,
      createdAt: daysAgo(30),
    });
    const faded = await createSpriteRow({ authorId: author.id });
    const banned = await createSpriteRow({
      authorId: author.id,
      bannedAt: new Date(),
    });

    await like(loved.id, daysAgo(1));
    await like(loved.id, daysAgo(2));
    await like(rediscovered.id, daysAgo(3));
    for (let i = 0; i < 3; i += 1) {
      await like(faded.id, daysAgo(20));
      await like(banned.id, daysAgo(1));
    }

    const top = await caller(sessionFor(moderator)).stats.topSprites({
      days: 7,
    });

    expect(top.map((entry) => [entry.id, entry.likes])).toEqual([
      [loved.id, 2],
      [rediscovered.id, 1],
    ]);
  });
});

describe('where visits come from', () => {
  it('spells a referrer as its host, lowercase and without www', () => {
    expect(referrerHost('https://www.Reddit.com/r/PixelArt?sort=new')).toBe(
      'reddit.com',
    );
    expect(referrerHost('android-app://com.reddit.frontpage/')).toBe(
      'com.reddit.frontpage',
    );
    expect(referrerHost('http://localhost:4400/s/abc')).toBe('localhost');
    expect(referrerHost('')).toBeNull();
    expect(referrerHost('javascript:alert(1)')).toBeNull();
    expect(referrerHost('file:///etc/hosts')).toBeNull();
  });

  it('counts each arrival under its host, busiest first', async () => {
    const moderator = await createModerator();

    await caller().stats.recordReferral({ host: 'reddit.com' });
    await caller().stats.recordReferral({ host: 'itch.io' });
    await caller().stats.recordReferral({ host: 'reddit.com' });

    const referrers = await caller(sessionFor(moderator)).stats.referrers({
      days: 7,
    });

    expect(referrers).toEqual({
      hosts: [
        { host: 'reddit.com', arrivals: 2 },
        { host: 'itch.io', arrivals: 1 },
      ],
      others: 0,
      total: 3,
    });
  });

  it('leaves out the days before the range, and sums up the long tail', async () => {
    const moderator = await createModerator();

    await db.insert(dailyReferrer).values([
      { day: statsDay(daysAgo(10)), host: 'old.example', count: 50 },
      ...Array.from({ length: 16 }, (_, i) => ({
        day: statsDay(daysAgo(1)),
        host: `site${String(i).padStart(2, '0')}.example`,
        count: 1,
      })),
    ]);

    const referrers = await caller(sessionFor(moderator)).stats.referrers({
      days: 7,
    });

    expect(referrers.hosts).toHaveLength(15);
    expect(referrers.hosts.some(({ host }) => host === 'old.example')).toBe(
      false,
    );
    expect(referrers.others).toBe(1);
    expect(referrers.total).toBe(16);
  });

  it('refuses a host no referrer could have been reduced to', async () => {
    for (const host of [
      '',
      'a b',
      '<b>x</b>',
      'x'.repeat(REFERRER_HOST_MAX + 1),
    ]) {
      await expect(
        caller().stats.recordReferral({ host }),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    }
  });
});
