import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@repo/db';
import { sql } from 'drizzle-orm';
import type { JokeListItem } from '#features/joke/service';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createJokeRow, createUser } from '#tests/helpers/db';

// Two jokes tie on `likeCount`, two of those also tie on `createdAt`: the feed
// is ordered by (like_count, created_at, id) DESC, and only a fixture with both
// kinds of tie exercises the whole key.
const AT = {
  early: new Date('2026-01-01T10:00:00.000Z'),
  late: new Date('2026-01-02T10:00:00.000Z'),
};

async function seedFeed(authorId: string) {
  return [
    await createJokeRow({ authorId, likeCount: 5, createdAt: AT.late }),
    await createJokeRow({ authorId, likeCount: 5, createdAt: AT.early }),
    await createJokeRow({ authorId, likeCount: 5, createdAt: AT.early }),
    await createJokeRow({ authorId, likeCount: 2, createdAt: AT.late }),
    await createJokeRow({ authorId, likeCount: 0, createdAt: AT.early }),
  ];
}

/** The same three keys the SQL orders by, so the test states them itself. */
function expectedOrder(rows: Awaited<ReturnType<typeof seedFeed>>) {
  return [...rows]
    .sort(
      (a, b) =>
        b.likeCount - a.likeCount ||
        b.createdAt.getTime() - a.createdAt.getTime() ||
        b.id.localeCompare(a.id),
    )
    .map((row) => row.id);
}

describe('joke.list', () => {
  it('answers an empty feed rather than failing', async () => {
    await expect(caller().joke.list({ limit: 10 })).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
  });

  it('orders by like count, then recency, then id', async () => {
    const author = await createUser();
    const rows = await seedFeed(author.id);

    const { items } = await caller().joke.list({ limit: 50 });

    expect(items.map((item) => item.id)).toEqual(expectedOrder(rows));
  });

  it('walks every row exactly once when paginated', async () => {
    const author = await createUser();
    const rows = await seedFeed(author.id);

    const seen: JokeListItem[] = [];
    let cursor: string | undefined;

    do {
      const page = await caller().joke.list({ limit: 2, cursor });
      seen.push(...page.items);
      cursor = page.nextCursor ?? undefined;
      // The loop is the assertion, so it must not be the thing that hangs.
      expect(seen.length).toBeLessThanOrEqual(rows.length);
    } while (cursor);

    // No duplicate and no gap, across the ties the fixture is built around.
    expect(seen.map((item) => item.id)).toEqual(expectedOrder(rows));
  });

  it('walks rows written a fraction of a millisecond apart', async () => {
    const author = await createUser();
    // Written the way Postgres writes them: `now()` resolves to microseconds,
    // and nothing in the app gets to choose otherwise. A JS `Date` cannot hold
    // that tail, so a cursor built from such a row is only exact if the column
    // dropped the tail on write — which is what `precision: 3` is for. Left at
    // the Postgres default, the second row here falls between the truncated
    // cursor and the row it was cut from, and the feed never shows it.
    const { rows } = await db.execute<{ id: string }>(sql`
      insert into joke (title, content, category, author_id, like_count, created_at)
      values
        ('a', 'a', 'autre', ${author.id}, 7, timestamptz '2026-03-01T10:00:00.123456Z'),
        ('b', 'b', 'autre', ${author.id}, 7, timestamptz '2026-03-01T10:00:00.123400Z')
      returning id
    `);

    const seen: JokeListItem[] = [];
    let cursor: string | undefined;

    do {
      const page = await caller().joke.list({ limit: 1, cursor });
      seen.push(...page.items);
      cursor = page.nextCursor ?? undefined;
      expect(seen.length).toBeLessThanOrEqual(rows.length);
    } while (cursor);

    expect(seen.map((item) => item.id).sort()).toEqual(
      rows.map((row) => row.id).sort(),
    );
  });

  it('reports there is no next page on the last one', async () => {
    const author = await createUser();
    await createJokeRow({ authorId: author.id });

    const { nextCursor } = await caller().joke.list({ limit: 10 });

    expect(nextCursor).toBeNull();
  });

  it('filters by category without leaking the others', async () => {
    const author = await createUser();
    const carambar = await createJokeRow({
      authorId: author.id,
      category: 'carambar',
    });
    await createJokeRow({ authorId: author.id, category: 'absurde' });

    const { items } = await caller().joke.list({
      limit: 50,
      category: 'carambar',
    });

    expect(items.map((item) => item.id)).toEqual([carambar.id]);
  });

  it('never carries the author email', async () => {
    const author = await createUser({ email: 'secret@example.test' });
    await createJokeRow({ authorId: author.id });

    const { items } = await caller().joke.list({ limit: 10 });

    expect(items[0]?.author).toEqual({ id: author.id, name: author.name });
    expect(JSON.stringify(items)).not.toContain('secret@example.test');
  });
});

describe('joke.list cursor', () => {
  let cursor: string;

  beforeEach(async () => {
    const author = await createUser();
    await seedFeed(author.id);
    const page = await caller().joke.list({ limit: 2 });
    cursor = page.nextCursor ?? '';
  });

  // Every row below is malformed in exactly one field, the other two being
  // valid — otherwise a row named for the like count would pass on the id
  // alone, and stop testing what it claims the day the count check is dropped.
  const DATE = '2026-01-01T10:00:00.000Z';
  const UUID = '00000000-0000-4000-8000-000000000000';

  it.each([
    ['not a cursor at all', 'nope'],
    ['a like count that is not a number', `abc|${DATE}|${UUID}`],
    ['a like count that is not an integer', `1.5|${DATE}|${UUID}`],
    // Both of these reach an int4 comparison that Postgres answers with 22003
    // — a 500 for a malformed request, the trap the id fell into below.
    // `Number.isInteger(1e30)` is true, so an integer check alone lets them by.
    [
      'a like count too large for an int4',
      `1${'0'.repeat(30)}|${DATE}|${UUID}`,
    ],
    ['a like count in exponent notation', `1e30|${DATE}|${UUID}`],
    // `Number('')` is 0, which would silently ask for a different page.
    ['an empty like count', `|${DATE}|${UUID}`],
    ['a negative like count', `-1|${DATE}|${UUID}`],
    ['a date that is not one', `1|nope|${UUID}`],
    ['an empty id', `1|${DATE}|`],
    // The last field reaches the WHERE clause as a uuid, so an id that is not
    // one has to be caught here — otherwise Postgres raises 22P02 and a plainly
    // malformed request answers 500.
    ['an id that is not a uuid', `1|${DATE}|nope`],
    ['an id carrying the separator', `1|${DATE}|a|b`],
  ])('rejects %s', async (_label, malformed) => {
    await expect(
      caller().joke.list({ limit: 2, cursor: malformed }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('resumes after the page it was issued for', async () => {
    const first = await caller().joke.list({ limit: 2 });
    const second = await caller().joke.list({ limit: 2, cursor });

    const firstIds = first.items.map((item) => item.id);
    expect(second.items.map((item) => item.id)).not.toEqual(
      expect.arrayContaining(firstIds),
    );
  });
});

describe('joke.mine', () => {
  it('returns only the caller own jokes', async () => {
    const mine = await createUser();
    const theirs = await createUser();
    const own = await createJokeRow({ authorId: mine.id });
    await createJokeRow({ authorId: theirs.id });

    const { items } = await caller(sessionFor(mine)).joke.mine({ limit: 50 });

    expect(items.map((item) => item.id)).toEqual([own.id]);
  });
});
