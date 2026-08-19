import { db } from '@repo/db';
import { notification } from '@repo/db/schema';
import { SPRITE_DRAFT } from '@repo/contract/sprite';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { notificationBus } from '#features/notification/events';
import {
  listNotificationsSince,
  type NotificationListItem,
} from '#features/notification/service';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createSpriteRow, createUser, testPixels } from '#tests/helpers/db';

/** Everything one reader has been told, oldest first. Read straight, not through a procedure. */
async function rowsFor(recipientId: string) {
  return db
    .select()
    .from(notification)
    .where(eq(notification.recipientId, recipientId))
    .orderBy(notification.id);
}

describe('like notifications', () => {
  it('tells the author who liked their sprite', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(reader)).sprite.like({ id: target.id });

    const rows = await rowsFor(author.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: 'like',
      actorId: reader.id,
      spriteId: target.id,
      forkId: null,
      openedAt: null,
      readAt: null,
    });
  });

  it('says nothing when the author likes their own sprite', async () => {
    const author = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(author)).sprite.like({ id: target.id });

    expect(await rowsFor(author.id)).toHaveLength(0);
  });

  /*
   * The event happened, so the row stays — and the reader is told once, not once
   * per change of mind. Both halves are the partial unique index in `@repo/db`
   * rather than anything the service remembers to check.
   */
  it('tells the author once across an unlike and a second like', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    const readerCalls = caller(sessionFor(reader));

    await readerCalls.sprite.like({ id: target.id });
    await readerCalls.sprite.unlike({ id: target.id });
    await readerCalls.sprite.like({ id: target.id });

    expect(await rowsFor(author.id)).toHaveLength(1);
  });

  it('tells the author once per reader', async () => {
    const author = await createUser();
    const first = await createUser();
    const second = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(first)).sprite.like({ id: target.id });
    await caller(sessionFor(second)).sprite.like({ id: target.id });

    expect(await rowsFor(author.id)).toHaveLength(2);
  });
});

describe('fork notifications', () => {
  it('tells the parent author when a fork is published outright', async () => {
    const author = await createUser();
    const forker = await createUser();
    const original = await createSpriteRow({ authorId: author.id });

    const fork = await caller(sessionFor(forker)).sprite.create({
      title: 'Ma version',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: original.id,
    });

    const rows = await rowsFor(author.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: 'fork',
      actorId: forker.id,
      spriteId: original.id,
      forkId: fork.id,
    });
  });

  it('says nothing when the author forks their own sprite', async () => {
    const author = await createUser();
    const original = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(author)).sprite.create({
      title: 'Ma version',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: original.id,
    });

    expect(await rowsFor(author.id)).toHaveLength(0);
  });

  /*
   * A draft fork is nobody's business but its author's — `forkCount()` counts
   * published forks alone, so a line announced now would lead to a page the
   * recipient cannot open. Publishing is where it becomes real, and where the
   * notification is raised instead.
   */
  it('waits for the draft fork to be published', async () => {
    const author = await createUser();
    const forker = await createUser();
    const original = await createSpriteRow({ authorId: author.id });
    const forkerCalls = caller(sessionFor(forker));

    const fork = await forkerCalls.sprite.create({
      title: 'Mise de côté',
      pixels: testPixels(),
      category: 'objects',
      status: SPRITE_DRAFT,
      forkedFrom: original.id,
    });

    expect(await rowsFor(author.id)).toHaveLength(0);

    await forkerCalls.sprite.publish({ id: fork.id });

    const rows = await rowsFor(author.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ type: 'fork', forkId: fork.id });
  });

  it('does not tell the parent author twice when publish is retried', async () => {
    const author = await createUser();
    const forker = await createUser();
    const original = await createSpriteRow({ authorId: author.id });
    const forkerCalls = caller(sessionFor(forker));

    const fork = await forkerCalls.sprite.create({
      title: 'Mise de côté',
      pixels: testPixels(),
      category: 'objects',
      status: SPRITE_DRAFT,
      forkedFrom: original.id,
    });

    await forkerCalls.sprite.publish({ id: fork.id });
    await forkerCalls.sprite.publish({ id: fork.id });

    expect(await rowsFor(author.id)).toHaveLength(1);
  });
});

describe('notification.list', () => {
  it('brings back what each kind of sentence is built from', async () => {
    const author = await createUser({ name: 'Alice' });
    const other = await createUser({ name: 'Bob' });
    const original = await createSpriteRow({
      authorId: author.id,
      title: 'Chateau fort',
    });

    await caller(sessionFor(other)).sprite.like({ id: original.id });
    const fork = await caller(sessionFor(other)).sprite.create({
      title: 'Chateau plus fort',
      pixels: testPixels(),
      category: 'objects',
      forkedFrom: original.id,
    });

    const { items } = await caller(sessionFor(author)).notification.list({
      limit: 10,
    });

    // Newest first, so the fork leads.
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      type: 'fork',
      actorName: 'Bob',
      spriteTitle: 'Chateau fort',
      forkTitle: 'Chateau plus fort',
    });
    expect(items[0]?.forkSlug).toBe(fork.slug);
    expect(items[1]).toMatchObject({
      type: 'like',
      actorName: 'Bob',
      spriteTitle: 'Chateau fort',
      forkSlug: null,
      forkTitle: null,
    });
  });

  it('shows a reader only their own', async () => {
    const author = await createUser();
    const stranger = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(reader)).sprite.like({ id: target.id });

    const { items } = await caller(sessionFor(stranger)).notification.list({
      limit: 10,
    });

    expect(items).toHaveLength(0);
  });

  it('walks its pages by the cursor, newest first', async () => {
    const author = await createUser();
    const readers = await Promise.all([
      createUser(),
      createUser(),
      createUser(),
    ]);
    const target = await createSpriteRow({ authorId: author.id });

    // Serially, so the ids are in a known order — the column is the ordering key.
    for (const reader of readers) {
      await caller(sessionFor(reader)).sprite.like({ id: target.id });
    }

    const authorCalls = caller(sessionFor(author));
    const first = await authorCalls.notification.list({ limit: 2 });

    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).not.toBeNull();
    expect(first.items[0]?.actorName).toBe(readers[2]?.name);

    const second = await authorCalls.notification.list({
      limit: 2,
      cursor: first.nextCursor ?? undefined,
    });

    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect(second.items[0]?.actorName).toBe(readers[0]?.name);
  });
});

describe('opened and read', () => {
  /*
   * The two states answer different questions, and this is the test that says
   * so: opening the panel settles the badge and makes no claim about any line.
   */
  it('marking opened empties the count and leaves every line unread', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    const authorCalls = caller(sessionFor(author));

    await caller(sessionFor(reader)).sprite.like({ id: target.id });

    expect(await authorCalls.notification.unopened()).toEqual({ count: 1 });

    await authorCalls.notification.markOpened();

    expect(await authorCalls.notification.unopened()).toEqual({ count: 0 });
    const [row] = await rowsFor(author.id);
    expect(row?.openedAt).not.toBeNull();
    expect(row?.readAt).toBeNull();
  });

  it('marking one read also settles it for the badge', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });
    const authorCalls = caller(sessionFor(author));

    await caller(sessionFor(reader)).sprite.like({ id: target.id });
    const [before] = await rowsFor(author.id);

    await authorCalls.notification.markRead({ id: before!.id });

    const [after] = await rowsFor(author.id);
    expect(after?.readAt).not.toBeNull();
    // A line reached from the page rather than from the panel would otherwise
    // stay in the count for ever.
    expect(after?.openedAt).not.toBeNull();
    expect(await authorCalls.notification.unopened()).toEqual({ count: 0 });
  });

  it('refuses an id that belongs to somebody else', async () => {
    const author = await createUser();
    const reader = await createUser();
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(reader)).sprite.like({ id: target.id });
    const [row] = await rowsFor(author.id);

    await expect(
      caller(sessionFor(reader)).notification.markRead({ id: row!.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

/** What `notification.onNew` hands a caller — see `open` below on its shape. */
type NotificationStream = Awaited<
  ReturnType<ReturnType<typeof caller>['notification']['onNew']>
>;

describe('notification.onNew', () => {
  /**
   * Opens a live stream and steps it by hand.
   *
   * Two things it does that a `for await` would not. It **primes** the
   * generator: an async generator runs no line of its body until something
   * pulls it, so until that first pull the procedure has not subscribed to
   * anything and an emit would reach nobody — every test below emits after
   * opening, and each one of them hangs without this. And it pulls one value at
   * a time, since this stream has no end of its own and a loop would hold the
   * test open until the suite's timeout.
   *
   * Nothing is pulled ahead: a `return()` queued behind a `next()` that is
   * waiting on the bus would never be reached, and `close()` would hang where
   * the stream is meant to end.
   */
  function open(stream: NotificationStream) {
    /*
     * tRPC types a subscription's yield as `TrackedData` — `{ id, data }` —
     * because that is what a *client* is handed, once the SSE consumer has
     * unwrapped the envelope. `createCaller` skips that boundary, as it skips
     * the `errorFormatter`, so what actually arrives here is the envelope
     * `tracked()` built. Said once, so that every assertion below can be plain.
     */
    const envelopes = stream as unknown as AsyncIterable<
      [id: string, item: NotificationListItem, marker: symbol]
    >;
    const iterator = envelopes[Symbol.asyncIterator]();
    let primed: ReturnType<typeof iterator.next> | null = iterator.next();

    return {
      // The tracked envelope is `[id, data]`: the first half is what an SSE
      // frame carries as its `id:` and what a browser hands back on reconnect,
      // the second is the row.
      next: async () => {
        const pull = primed ?? iterator.next();
        primed = null;
        const result = await pull;

        // A stream that has ended has no value to hand over, and an assertion
        // three lines down on `undefined` would say nothing about why.
        if (result.done) throw new Error('the stream ended');

        return result.value;
      },
      close: () => iterator.return?.(),
    };
  }

  it('replays what the reader missed, oldest first', async () => {
    const author = await createUser();
    const first = await createUser({ name: 'Bo' });
    const second = await createUser({ name: 'Cy' });
    const target = await createSpriteRow({ authorId: author.id });

    // Serially: the ids are the ordering key, and the cursor below is one of
    // them.
    await caller(sessionFor(first)).sprite.like({ id: target.id });
    await caller(sessionFor(second)).sprite.like({ id: target.id });
    const [seen, missed] = await rowsFor(author.id);

    // « The last id I saw was the first one » — what a reconnecting browser
    // sends, and what the whole of this procedure is built around.
    const stream = open(
      await caller(sessionFor(author)).notification.onNew({
        lastEventId: seen!.id,
      }),
    );

    const [eventId, item] = await stream.next();
    expect(item.id).toBe(missed!.id);
    expect(item.actorName).toBe('Cy');
    // Carried as a string, since that is what an SSE frame holds.
    expect(eventId).toBe(String(missed!.id));

    await stream.close();
  });

  /*
   * The seam between the two halves, and the reason the id has to be monotonic.
   *
   * A reconnect's buffer holds whatever was emitted while the replay query was
   * in flight, which may well be a row that query has just returned. The emit
   * below is that duplicate, written by hand because a race cannot be asked to
   * happen on cue — and the like after it is what proves the stream skipped
   * rather than merely stalled.
   */
  it('does not repeat a row the replay has already sent', async () => {
    const author = await createUser();
    const first = await createUser();
    const second = await createUser();
    const third = await createUser({ name: 'Di' });
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(first)).sprite.like({ id: target.id });
    await caller(sessionFor(second)).sprite.like({ id: target.id });
    const [seen] = await rowsFor(author.id);

    const stream = open(
      await caller(sessionFor(author)).notification.onNew({
        lastEventId: seen!.id,
      }),
    );

    const [, replayed] = await stream.next();

    notificationBus.emit(author.id, replayed);
    await caller(sessionFor(third)).sprite.like({ id: target.id });

    const [, next] = await stream.next();
    expect(next.actorName).toBe('Di');

    await stream.close();
  });

  it('replays nothing on a first connection, and carries on from there', async () => {
    const author = await createUser();
    const before = await createUser({ name: 'Bo' });
    const after = await createUser({ name: 'Cy' });
    const target = await createSpriteRow({ authorId: author.id });

    await caller(sessionFor(before)).sprite.like({ id: target.id });

    // No `lastEventId`: the reader has never been here, so what is already in
    // the table is the list's business rather than the stream's.
    const stream = open(
      await caller(sessionFor(author)).notification.onNew({}),
    );

    await caller(sessionFor(after)).sprite.like({ id: target.id });

    const [, item] = await stream.next();
    expect(item.actorName).toBe('Cy');

    await stream.close();
  });
});

describe('listNotificationsSince', () => {
  /*
   * The cap the procedure passes as `MAX_REPLAY`. Past it the reader is served
   * by the list refetching, which every event they do receive asks for.
   */
  it('stops at the limit rather than pouring a backlog down the stream', async () => {
    const author = await createUser();
    const readers = await Promise.all([
      createUser(),
      createUser(),
      createUser(),
    ]);
    const target = await createSpriteRow({ authorId: author.id });

    for (const reader of readers) {
      await caller(sessionFor(reader)).sprite.like({ id: target.id });
    }

    const rows = await rowsFor(author.id);
    const missed = await listNotificationsSince({
      recipientId: author.id,
      afterId: rows[0]!.id,
      limit: 1,
    });

    // The oldest of the two that came after, not the newest: a replay walks
    // forward, so the cursor the generator carries only ever moves that way.
    expect(missed).toHaveLength(1);
    expect(missed[0]?.id).toBe(rows[1]!.id);
  });
});
