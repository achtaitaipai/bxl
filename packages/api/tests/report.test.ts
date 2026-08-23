import { db } from '@repo/db';
import { notification, report, user } from '@repo/db/schema';
import { REPORTS_PER_HOUR } from '@repo/contract/report';
import { SPRITE_DRAFT } from '@repo/contract/sprite';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import {
  createModerator,
  createSpriteRow,
  createUser,
  testPixels,
} from '#tests/helpers/db';

/** A message long enough to clear `REPORT_MESSAGE_MIN_LENGTH`. */
const MESSAGE = 'This drawing is not appropriate for the gallery.';

/** Every report row, read straight rather than through a procedure. */
function allReports() {
  return db.select().from(report);
}

/** Everything one reader has been told about, oldest first. */
function notificationsFor(recipientId: string) {
  return db
    .select()
    .from(notification)
    .where(eq(notification.recipientId, recipientId))
    .orderBy(notification.id);
}

describe('reporting a sprite', () => {
  it('writes one row naming the drawing and nothing else', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await expect(
      caller(sessionFor(reader)).report.sprite({
        id: target.id,
        message: MESSAGE,
      }),
    ).resolves.toEqual({ reported: true });

    const rows = await allReports();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      spriteId: target.id,
      targetUserId: null,
      reporterId: reader.id,
      message: MESSAGE,
    });
  });

  it('refuses a second report of the same drawing by the same reader', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    const call = caller(sessionFor(reader));

    await call.report.sprite({ id: target.id, message: MESSAGE });

    await expect(
      call.report.sprite({ id: target.id, message: 'Saying it again.' }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });

    // And the first message is the one that survives: a second report does not
    // rewrite a record a moderator may already have read.
    const rows = await allReports();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.message).toBe(MESSAGE);
  });

  it('lets two readers report the same drawing', async () => {
    const author = await createUser();
    const one = await createUser();
    const two = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(one)).report.sprite({
      id: target.id,
      message: MESSAGE,
    });
    await caller(sessionFor(two)).report.sprite({
      id: target.id,
      message: MESSAGE,
    });

    expect(await allReports()).toHaveLength(2);
  });

  it('refuses to report your own drawing', async () => {
    const author = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await expect(
      caller(sessionFor(author)).report.sprite({
        id: target.id,
        message: MESSAGE,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect(await allReports()).toHaveLength(0);
  });

  it('answers 404 for a draft, a banned sprite and a closed author', async () => {
    const author = await createUser();
    const reader = await createUser();
    const call = caller(sessionFor(reader));

    const draft = await createSpriteRow({
      authorId: author.id,
      status: SPRITE_DRAFT,
      pixels: testPixels(),
    });
    const banned = await createSpriteRow({
      authorId: author.id,
      bannedAt: new Date(),
      pixels: testPixels(),
    });

    await expect(
      call.report.sprite({ id: draft.id, message: MESSAGE }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      call.report.sprite({ id: banned.id, message: MESSAGE }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const closed = await createUser({ bannedAt: new Date() });
    const theirs = await createSpriteRow({
      authorId: closed.id,
      pixels: testPixels(),
    });
    await expect(
      call.report.sprite({ id: theirs.id, message: MESSAGE }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(await allReports()).toHaveLength(0);
  });

  it('refuses a message shorter than the contract allows', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await expect(
      caller(sessionFor(reader)).report.sprite({
        id: target.id,
        message: 'bad',
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('refuses a signed-out caller', async () => {
    const author = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await expect(
      caller().report.sprite({ id: target.id, message: MESSAGE }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('stops one reader past the hourly ceiling', async () => {
    const author = await createUser();
    const reader = await createUser();
    const call = caller(sessionFor(reader));

    // One target each, so the unique index is never what refuses them.
    for (let n = 0; n < REPORTS_PER_HOUR; n += 1) {
      const target = await createSpriteRow({
        authorId: author.id,
        pixels: testPixels(),
      });
      await call.report.sprite({ id: target.id, message: MESSAGE });
    }

    const oneMore = await createSpriteRow({
      authorId: author.id,
      pixels: testPixels(),
    });
    await expect(
      call.report.sprite({ id: oneMore.id, message: MESSAGE }),
    ).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });

    expect(await allReports()).toHaveLength(REPORTS_PER_HOUR);
  });
});

describe('reporting an account', () => {
  it('writes one row naming the account and no sprite', async () => {
    const target = await createUser();
    const reader = await createUser();

    await caller(sessionFor(reader)).report.user({
      handle: target.handle,
      message: MESSAGE,
    });

    const rows = await allReports();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      spriteId: null,
      targetUserId: target.id,
      reporterId: reader.id,
    });
  });

  it('refuses a second report of the same account, and reporting yourself', async () => {
    const target = await createUser();
    const reader = await createUser();

    await caller(sessionFor(reader)).report.user({
      handle: target.handle,
      message: MESSAGE,
    });

    await expect(
      caller(sessionFor(reader)).report.user({
        handle: target.handle,
        message: MESSAGE,
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });

    await expect(
      caller(sessionFor(target)).report.user({
        handle: target.handle,
        message: MESSAGE,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('answers 404 for an unknown handle and for a closed account', async () => {
    const reader = await createUser();
    const closed = await createUser({ bannedAt: new Date() });
    const call = caller(sessionFor(reader));

    await expect(
      call.report.user({ handle: 'nobody-at-all', message: MESSAGE }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      call.report.user({ handle: closed.handle, message: MESSAGE }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('what a report tells the moderators', () => {
  it('writes one line for every moderator, naming the report and no sprite', async () => {
    const author = await createUser();
    const reader = await createUser();
    const one = await createModerator();
    const two = await createModerator();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(reader)).report.sprite({
      id: target.id,
      message: MESSAGE,
    });

    const [written] = await allReports();
    for (const moderator of [one, two]) {
      const rows = await notificationsFor(moderator.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        type: 'report',
        actorId: reader.id,
        reportId: written?.id,
        // Null on purpose — a report reaches its subject through `report`, so
        // that banning the drawing does not take the line with it.
        spriteId: null,
        forkId: null,
      });
    }

    // Not to the author: a report is not news for the person being reported.
    expect(await notificationsFor(author.id)).toHaveLength(0);
  });

  it('does not tell a moderator about their own report', async () => {
    const author = await createUser();
    const reporting = await createModerator();
    const other = await createModerator();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(reporting)).report.sprite({
      id: target.id,
      message: MESSAGE,
    });

    expect(await notificationsFor(reporting.id)).toHaveLength(0);
    expect(await notificationsFor(other.id)).toHaveLength(1);
  });

  it('tells nobody, and still records the report, when there are no moderators', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await expect(
      caller(sessionFor(reader)).report.sprite({
        id: target.id,
        message: MESSAGE,
      }),
    ).resolves.toEqual({ reported: true });

    expect(await allReports()).toHaveLength(1);
    expect(await db.select().from(notification)).toHaveLength(0);
  });

  it('tells a closed moderator nothing', async () => {
    const author = await createUser();
    const reader = await createUser();
    const closed = await createModerator({ bannedAt: new Date() });
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(reader)).report.sprite({
      id: target.id,
      message: MESSAGE,
    });

    expect(await notificationsFor(closed.id)).toHaveLength(0);
  });

  /**
   * The one asymmetry with a like, and the easiest thing to "fix" away: a like's
   * line drops out when its sprite is banned, and a report's must not — or acting
   * on a report is what makes the record of it disappear.
   */
  it('keeps the line in the moderator panel after they ban the drawing', async () => {
    const author = await createUser();
    const reader = await createUser();
    const moderator = await createModerator();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(reader)).report.sprite({
      id: target.id,
      message: MESSAGE,
    });

    const before = await caller(sessionFor(moderator)).notification.list({
      limit: 20,
    });
    expect(before.items).toHaveLength(1);

    await caller(sessionFor(moderator)).moderation.banSprite({ id: target.id });

    const after = await caller(sessionFor(moderator)).notification.list({
      limit: 20,
    });
    expect(after.items).toHaveLength(1);
    expect(after.items[0]).toMatchObject({
      type: 'report',
      reportSpriteSlug: target.slug,
      reportSpriteTitle: target.title,
      spriteSlug: null,
    });

    // And the badge agrees with the panel, which is the one thing `countUnopened`
    // may never stop doing.
    await expect(
      caller(sessionFor(moderator)).notification.unopened(),
    ).resolves.toEqual({ count: 1 });
  });

  it('names the reported account on a profile report', async () => {
    const target = await createUser();
    const reader = await createUser();
    const moderator = await createModerator();

    await caller(sessionFor(reader)).report.user({
      handle: target.handle,
      message: MESSAGE,
    });

    const panel = await caller(sessionFor(moderator)).notification.list({
      limit: 20,
    });
    expect(panel.items[0]).toMatchObject({
      type: 'report',
      reportedHandle: target.handle,
      reportSpriteSlug: null,
      spriteSlug: null,
    });
  });

  it('takes its notifications with it when the drawing is deleted', async () => {
    const author = await createUser();
    const reader = await createUser();
    const moderator = await createModerator();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(reader)).report.sprite({
      id: target.id,
      message: MESSAGE,
    });
    expect(await notificationsFor(moderator.id)).toHaveLength(1);

    await caller(sessionFor(author)).sprite.remove({ id: target.id });

    expect(await allReports()).toHaveLength(0);
    expect(await notificationsFor(moderator.id)).toHaveLength(0);
  });
});

describe('who may read what was reported', () => {
  it('refuses the count and the list to everyone but a moderator', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(reader)).report.sprite({
      id: target.id,
      message: MESSAGE,
    });

    await expect(
      caller().report.countForSprite({ id: target.id }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(
      caller(sessionFor(reader)).report.countForSprite({ id: target.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      caller(sessionFor(reader)).report.listForSprite({
        id: target.id,
        limit: 20,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // The author of the drawing is not entitled to it either: who reported them
    // is not theirs to read.
    await expect(
      caller(sessionFor(author)).report.listForSprite({
        id: target.id,
        limit: 20,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('refuses a moderator whose role was taken away, without waiting for the cookie', async () => {
    const author = await createUser();
    const reader = await createUser();
    const moderator = await createModerator();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(reader)).report.sprite({
      id: target.id,
      message: MESSAGE,
    });

    // The session object still says moderator — it is what a five-minute cookie
    // cache would keep saying. The table is what decides.
    const stale = sessionFor(moderator);
    await db
      .update(user)
      .set({ role: 'member' })
      .where(eq(user.id, moderator.id));

    await expect(
      caller(stale).report.countForSprite({ id: target.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('says nothing about reports in the payload a reader gets', async () => {
    const author = await createUser();
    const reader = await createUser();
    const moderator = await createModerator();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(reader)).report.sprite({
      id: target.id,
      message: MESSAGE,
    });

    // Asserted on the keys rather than on a value, so that a later « let us just
    // add a nullable field » is caught here rather than shipped.
    const fiche = await caller(sessionFor(reader)).sprite.bySlug({
      slug: target.slug,
    });
    expect(Object.keys(fiche).some((key) => /report/i.test(key))).toBe(false);

    const profile = await caller(sessionFor(reader)).profile.byHandle({
      handle: author.handle,
    });
    expect(Object.keys(profile).some((key) => /report/i.test(key))).toBe(false);

    // A moderator reads the number through its own procedure instead.
    await expect(
      caller(sessionFor(moderator)).report.countForSprite({ id: target.id }),
    ).resolves.toEqual({ total: 1 });
  });

  it('counts the people who reported, and lists what they said', async () => {
    const author = await createUser();
    const one = await createUser();
    const two = await createUser();
    const moderator = await createModerator();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(one)).report.sprite({
      id: target.id,
      message: 'The first thing said about it.',
    });
    await caller(sessionFor(two)).report.sprite({
      id: target.id,
      message: 'The second thing said about it.',
    });

    const call = caller(sessionFor(moderator));
    await expect(
      call.report.countForSprite({ id: target.id }),
    ).resolves.toEqual({ total: 2 });

    const list = await call.report.listForSprite({ id: target.id, limit: 20 });
    expect(list.items).toHaveLength(2);
    expect(list.nextCursor).toBeNull();

    // Both of them, as a set rather than in an order. These two land inside the
    // same millisecond, so `created_at` ties and the id decides — and the id is
    // a uuid, so which of the two comes first is genuinely arbitrary. What the
    // ordering key guarantees is that a *page boundary* cannot cut through a
    // tie, which the pagination test below is what proves.
    expect(list.items.map((row) => row.message).sort()).toEqual([
      'The first thing said about it.',
      'The second thing said about it.',
    ]);

    // The byline travels whole, so a moderator can see who they are reading.
    const said = list.items.find(
      (row) => row.message === 'The second thing said about it.',
    );
    expect(said?.reporter).toMatchObject({
      id: two.id,
      name: two.name,
      handle: two.handle,
    });
    expect(list.items.map((row) => row.reporter.id).sort()).toEqual(
      [one.id, two.id].sort(),
    );
  });

  it('counts an account with no reports as none, and an unknown handle too', async () => {
    const someone = await createUser();
    const moderator = await createModerator();
    const call = caller(sessionFor(moderator));

    await expect(
      call.report.countForUser({ handle: someone.handle }),
    ).resolves.toEqual({ total: 0 });
    await expect(
      call.report.countForUser({ handle: 'nobody-at-all' }),
    ).resolves.toEqual({ total: 0 });
  });

  it('paginates, and refuses a cursor of the wrong shape', async () => {
    const author = await createUser();
    const moderator = await createModerator();
    const target = await createSpriteRow({ authorId: author.id });

    for (let n = 0; n < 3; n += 1) {
      const reader = await createUser();
      await caller(sessionFor(reader)).report.sprite({
        id: target.id,
        message: `Report number ${n} about it.`,
      });
    }

    const call = caller(sessionFor(moderator));
    const first = await call.report.listForSprite({ id: target.id, limit: 2 });
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).not.toBeNull();

    const second = await call.report.listForSprite({
      id: target.id,
      limit: 2,
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();

    // No row is on both pages.
    const ids = [...first.items, ...second.items].map((row) => row.id);
    expect(new Set(ids).size).toBe(3);

    await expect(
      call.report.listForSprite({
        id: target.id,
        limit: 2,
        cursor: 'not-a-cursor',
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});
