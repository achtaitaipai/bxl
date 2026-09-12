import { beforeEach, describe, expect, it } from 'vitest';
import {
  SEARCH_MAX_LENGTH,
  SPRITE_SORTS,
  type SpriteSort,
} from '@repo/contract/sprite';
import type { SpriteListItem } from '#features/sprite/service';
import { caller, sessionFor } from '#tests/helpers/caller';
import {
  createSpriteRow,
  createUser,
  TEST_AVATAR_SEED,
  testPixels,
} from '#tests/helpers/db';

// Two sprites tie on `likeCount`, two of those also tie on `createdAt`:
// « popular » is ordered by (like_count, created_at, id) DESC, and only a
// fixture with both kinds of tie exercises the whole key.
const AT = {
  early: new Date('2026-01-01T10:00:00.000Z'),
  late: new Date('2026-01-02T10:00:00.000Z'),
};

async function seedFeed(authorId: string) {
  return [
    await createSpriteRow({ authorId, likeCount: 5, createdAt: AT.late }),
    await createSpriteRow({ authorId, likeCount: 5, createdAt: AT.early }),
    await createSpriteRow({ authorId, likeCount: 5, createdAt: AT.early }),
    await createSpriteRow({ authorId, likeCount: 2, createdAt: AT.late }),
    await createSpriteRow({ authorId, likeCount: 0, createdAt: AT.early }),
  ];
}

type FeedRows = Awaited<ReturnType<typeof seedFeed>>;

/** The same three keys « popular » orders by, stated by the test itself. */
function expectedByLikes(rows: FeedRows) {
  return [...rows]
    .sort(
      (a, b) =>
        b.likeCount - a.likeCount ||
        b.createdAt.getTime() - a.createdAt.getTime() ||
        b.id.localeCompare(a.id),
    )
    .map((row) => row.id);
}

/** The two the default sort orders by — the like count is not one of them. */
function expectedByRecency(rows: FeedRows) {
  return [...rows]
    .sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime() ||
        b.id.localeCompare(a.id),
    )
    .map((row) => row.id);
}

describe('sprite.list', () => {
  it('answers an empty feed rather than failing', async () => {
    await expect(caller().sprite.list({ limit: 10 })).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
  });

  it('orders by like count, then recency, then id', async () => {
    const author = await createUser();
    const rows = await seedFeed(author.id);

    const { items } = await caller().sprite.list({ limit: 50, sort: 'likes' });

    expect(items.map((item) => item.id)).toEqual(expectedByLikes(rows));
  });

  it('walks every row exactly once when paginated', async () => {
    const author = await createUser();
    const rows = await seedFeed(author.id);

    const seen: SpriteListItem[] = [];
    let cursor: string | undefined;

    do {
      const page = await caller().sprite.list({
        limit: 2,
        sort: 'likes',
        cursor,
      });
      seen.push(...page.items);
      cursor = page.nextCursor ?? undefined;
      // The loop is the assertion, so it must not be the thing that hangs.
      expect(seen.length).toBeLessThanOrEqual(rows.length);
    } while (cursor);

    // No duplicate and no gap, across the ties the fixture is built around.
    expect(seen.map((item) => item.id)).toEqual(expectedByLikes(rows));
  });

  it('walks rows written a millisecond apart', async () => {
    const author = await createUser();
    // The finest the feed can tell two rows apart, and the reason `created_at`
    // is stored as `timestamp_ms` rather than in whole seconds: the cursor is
    // built from the value that comes back, so a column coarser than a JS
    // `Date` would put both rows on the same key. The second would then fall
    // between the cursor and the row it was cut from, and never be shown.
    const at = new Date('2026-03-01T10:00:00.123Z');
    const rows = [
      await createSpriteRow({
        authorId: author.id,
        likeCount: 7,
        createdAt: at,
      }),
      await createSpriteRow({
        authorId: author.id,
        likeCount: 7,
        createdAt: new Date(at.getTime() - 1),
      }),
    ];

    const seen: SpriteListItem[] = [];
    let cursor: string | undefined;

    do {
      const page = await caller().sprite.list({ limit: 1, cursor });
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
    await createSpriteRow({ authorId: author.id });

    const { nextCursor } = await caller().sprite.list({ limit: 10 });

    expect(nextCursor).toBeNull();
  });

  it('filters by category without leaking the others', async () => {
    const author = await createUser();
    const tile = await createSpriteRow({
      authorId: author.id,
      category: 'tiles',
    });
    await createSpriteRow({ authorId: author.id, category: 'people' });

    const { items } = await caller().sprite.list({
      limit: 50,
      category: 'tiles',
    });

    expect(items.map((item) => item.id)).toEqual([tile.id]);
  });

  it('never carries the author email', async () => {
    const author = await createUser({ email: 'secret@example.test' });
    await createSpriteRow({ authorId: author.id });

    const { items } = await caller().sprite.list({ limit: 10 });

    // Spelled out whole rather than asserted field by field: what this test is
    // really about is that nothing *else* travels, so a column added to the
    // byline has to be added here too.
    expect(items[0]?.author).toEqual({
      id: author.id,
      name: author.name,
      handle: author.handle,
      avatar: { pixels: null, seed: TEST_AVATAR_SEED },
    });
    expect(JSON.stringify(items)).not.toContain('secret@example.test');
  });
});

// The number the home prints above the grid. Every one of these asks the same
// question twice — how many does `count` say, and how many does `list` hand over
// — because that is the only thing that can go wrong here: a filter reaching one
// of the two and not the other prints a number the reader can see is false.
describe('sprite.count', () => {
  const both = async (input: { category?: 'tiles' | 'people'; q?: string }) => {
    const [{ total }, { items }] = await Promise.all([
      caller().sprite.count(input),
      caller().sprite.list({ ...input, limit: 50 }),
    ]);

    return { total, listed: items.length };
  };

  it('counts nothing rather than failing', async () => {
    await expect(caller().sprite.count({})).resolves.toEqual({ total: 0 });
  });

  it('counts the whole feed when nothing narrows it', async () => {
    const author = await createUser();
    await seedFeed(author.id);

    expect(await both({})).toEqual({ total: 5, listed: 5 });
  });

  it('counts within the category, like the feed does', async () => {
    const author = await createUser();
    await createSpriteRow({ authorId: author.id, category: 'tiles' });
    await createSpriteRow({ authorId: author.id, category: 'tiles' });
    await createSpriteRow({ authorId: author.id, category: 'people' });

    expect(await both({ category: 'tiles' })).toEqual({ total: 2, listed: 2 });
  });

  it('composes the search with the category, like the feed does', async () => {
    const author = await createUser();
    await createSpriteRow({
      authorId: author.id,
      category: 'tiles',
      title: 'Château fort',
      slug: 'chateau-fort',
    });
    await createSpriteRow({
      authorId: author.id,
      category: 'people',
      title: 'Châtelaine',
      slug: 'chatelaine',
    });

    expect(await both({ q: 'chat', category: 'tiles' })).toEqual({
      total: 1,
      listed: 1,
    });
  });

  // The one rule that is the server's rather than the reader's, and the one this
  // count could most easily have forgotten: a draft is invisible, so it is
  // uncounted — including to its own author, since this number is about what the
  // page shows and the page shows what anyone can see.
  it('leaves drafts out', async () => {
    const author = await createUser();
    await createSpriteRow({ authorId: author.id });
    await createSpriteRow({ authorId: author.id, status: 'draft' });

    expect(await both({})).toEqual({ total: 1, listed: 1 });
  });
});

describe('sprite.list search', () => {
  /** A sprite under the two names it really has: its title, and its address. */
  const titled = (authorId: string, title: string, slug: string) =>
    createSpriteRow({ authorId, title, slug });

  it('finds an accented title through an unaccented query', async () => {
    const author = await createUser();
    const castle = await titled(author.id, 'Château fort', 'chateau-fort');
    await titled(author.id, 'Chat noir', 'chat-noir');

    // Neither the accent nor the case survives on either side — which is the
    // whole reason the match is made against a folded key rather than the title.
    const { items } = await caller().sprite.list({
      limit: 50,
      q: 'CHATEAU',
    });

    expect(items.map((item) => item.id)).toEqual([castle.id]);
  });

  it('matches anywhere in the title, not only at its start', async () => {
    const author = await createUser();
    const castle = await titled(author.id, 'Château fort', 'chateau-fort');

    const { items } = await caller().sprite.list({ limit: 50, q: 'fort' });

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
    const renamed = await caller().sprite.list({ limit: 50, q: 'donjon' });
    const former = await caller().sprite.list({ limit: 50, q: 'chateau' });

    expect(renamed.items.map((item) => item.id)).toEqual([created.id]);
    expect(former.items).toEqual([]);
  });

  it('answers an empty feed when nothing matches', async () => {
    const author = await createUser();
    await titled(author.id, 'Château fort', 'chateau-fort');

    await expect(
      caller().sprite.list({ limit: 50, q: 'licorne' }),
    ).resolves.toEqual({ items: [], nextCursor: null });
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

    const { items } = await caller().sprite.list({
      limit: 50,
      q: 'mur',
      category: 'tiles',
    });

    expect(items.map((item) => item.id)).toEqual([tile.id]);
  });

  it('filters on nothing when the query folds away to nothing', async () => {
    const author = await createUser();
    const rows = await seedFeed(author.id);

    // `slugify` would answer `sprite` here — its fallback for a title that is
    // not an address — and every seeded slug contains that word, so a search
    // built on it would look like it worked while matching by accident.
    const { items } = await caller().sprite.list({ limit: 50, q: '!!!' });

    expect(items.map((item) => item.id).sort()).toEqual(
      rows.map((row) => row.id).sort(),
    );
  });

  it('refuses a query longer than any title', async () => {
    await expect(
      caller().sprite.list({ limit: 10, q: 'a'.repeat(SEARCH_MAX_LENGTH + 1) }),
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
      const page = await caller().sprite.list({ limit: 2, q: 'chat', cursor });
      seen.push(...page.items.map((item) => item.id));
      cursor = page.nextCursor ?? undefined;
      expect(seen.length).toBeLessThanOrEqual(matching.length);
    } while (cursor);

    // The filter narrows the feed; the cursor still walks what is left of it.
    expect([...seen].sort()).toEqual(matching.map((row) => row.id).sort());
  });
});

/**
 * Every page of one feed, walked to the end through its own cursors.
 *
 * `max` is the row count the fixture wrote: the loop is what the assertions
 * below are made of, so it must not be the thing that hangs when a cursor stops
 * advancing.
 */
async function walkFeed(
  input: { sort?: SpriteSort; seed?: number; limit: number; cursor?: string },
  max: number,
) {
  const seen: string[] = [];
  let cursor = input.cursor;

  do {
    const page = await caller().sprite.list({ ...input, cursor });
    seen.push(...page.items.map((item) => item.id));
    cursor = page.nextCursor ?? undefined;
    expect(seen.length).toBeLessThanOrEqual(max);
  } while (cursor);

  return seen;
}

/** One arbitrary shuffle, and the sorts a cursor can be crossed between. */
const SEED = 12_345;
const SORTS = SPRITE_SORTS;

describe('sprite.list sorting', () => {
  it('orders by recency, then id', async () => {
    const author = await createUser();
    const rows = await seedFeed(author.id);

    const { items } = await caller().sprite.list({ limit: 50, sort: 'recent' });

    // The like count is what the fixture varies most, so a feed that ignores it
    // is the whole assertion: these are the same rows in another order.
    expect(items.map((item) => item.id)).toEqual(expectedByRecency(rows));
  });

  it('orders by recency when the request names no sort', async () => {
    const author = await createUser();
    const rows = await seedFeed(author.id);

    // What `DEFAULT_SPRITE_SORT` promises, asserted on the feed rather than on
    // the constant: an address that says nothing about ordering is the one the
    // gallery is read through most.
    const { items } = await caller().sprite.list({ limit: 50 });

    expect(items.map((item) => item.id)).toEqual(expectedByRecency(rows));
  });

  it('walks every row exactly once when recency is paginated', async () => {
    const author = await createUser();
    const rows = await seedFeed(author.id);

    const seen = await walkFeed({ limit: 2, sort: 'recent' }, rows.length);

    // No duplicate and no gap, across the `created_at` ties the fixture holds.
    expect([...seen].sort()).toEqual(rows.map((row) => row.id).sort());
  });

  it('shuffles the feed the same way for the same seed', async () => {
    const author = await createUser();
    const rows = await seedFeed(author.id);
    const shuffled = (seed: number) =>
      caller()
        .sprite.list({ limit: 50, sort: 'random', seed })
        .then(({ items }) => items.map((item) => item.id));

    const first = await shuffled(SEED);

    // A shuffle is a permutation, not a filter: the same rows come back.
    expect([...first].sort()).toEqual(rows.map((row) => row.id).sort());
    // Stable for a seed — which is what lets a reader scroll it, or share it.
    expect(await shuffled(SEED)).toEqual(first);
    // …and a different one is a different order, or nothing has been shuffled.
    expect(await shuffled(99_991)).not.toEqual(first);
  });

  it('walks every row exactly once when the shuffle is paginated', async () => {
    const author = await createUser();
    const rows = await seedFeed(author.id);

    const seen = await walkFeed(
      { limit: 2, sort: 'random', seed: SEED },
      rows.length,
    );

    expect([...seen].sort()).toEqual(rows.map((row) => row.id).sort());
  });

  it('refuses a seed outside what the contract allows', async () => {
    await expect(
      caller().sprite.list({ limit: 10, sort: 'random', seed: 0 }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('keeps dealing the shuffle when the cursor row is deleted', async () => {
    const author = await createUser();
    const rows = await seedFeed(author.id);

    const first = await caller().sprite.list({
      limit: 2,
      sort: 'random',
      seed: SEED,
    });
    // The author deletes what the reader has just been shown, before they ask
    // for the next page. A cursor cut from the row's id rather than from its
    // key would have nothing left to look the position up by, and the feed
    // would end here without saying so.
    await caller(sessionFor(author)).sprite.remove({
      id: first.items[1]?.id ?? '',
    });

    const rest = await walkFeed(
      { limit: 2, sort: 'random', seed: SEED, cursor: first.nextCursor ?? '' },
      rows.length,
    );

    // Everything the first page had not already shown, the deleted one apart.
    expect([...rest].sort()).toEqual(
      rows
        .map((row) => row.id)
        .filter((id) => !first.items.some((item) => item.id === id))
        .sort(),
    );
  });

  // Every sort writes a key of its own shape, so a cursor is only ever good for
  // the feed that issued it: fed to another, some field of that other's key
  // fails to read it, and the request is refused rather than answered with a
  // page cut from the wrong place.
  it.each(
    SORTS.flatMap((from) =>
      SORTS.filter((to) => to !== from).map((to) => ({ from, to })),
    ),
  )(
    'refuses a cursor cut from $from when sorting by $to',
    async ({ from, to }) => {
      const author = await createUser();
      await seedFeed(author.id);
      const { nextCursor } = await caller().sprite.list({
        limit: 2,
        sort: from,
        seed: SEED,
      });

      await expect(
        caller().sprite.list({
          limit: 2,
          sort: to,
          seed: SEED,
          cursor: nextCursor ?? '',
        }),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    },
  );
});

describe('sprite.list cursor', () => {
  let cursor: string;

  beforeEach(async () => {
    const author = await createUser();
    await seedFeed(author.id);
    const page = await caller().sprite.list({ limit: 2 });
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
    // SQLite compares whatever it is handed, so neither of these fails
    // downstream — they would quietly match a different page instead. This is
    // the only place the shape is enforced, and `Number.isInteger(1e30)` is
    // true, so an integer check alone lets them by.
    ['a like count beyond any real one', `1${'0'.repeat(30)}|${DATE}|${UUID}`],
    ['a like count in exponent notation', `1e30|${DATE}|${UUID}`],
    // `Number('')` is 0, which would silently ask for a different page.
    ['an empty like count', `|${DATE}|${UUID}`],
    ['a negative like count', `-1|${DATE}|${UUID}`],
    ['a date that is not one', `1|nope|${UUID}`],
    ['an empty id', `1|${DATE}|`],
    // The last field reaches the WHERE clause as an id, and SQLite is happy to
    // compare a string that is not a uuid against one — answering an empty page
    // for what is plainly a malformed request, rather than saying so.
    ['an id that is not a uuid', `1|${DATE}|nope`],
    ['an id carrying the separator', `1|${DATE}|a|b`],
  ])('rejects %s', async (_label, malformed) => {
    await expect(
      caller().sprite.list({ limit: 2, cursor: malformed }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('resumes after the page it was issued for', async () => {
    const first = await caller().sprite.list({ limit: 2 });
    const second = await caller().sprite.list({ limit: 2, cursor });

    const firstIds = first.items.map((item) => item.id);
    expect(second.items.map((item) => item.id)).not.toEqual(
      expect.arrayContaining(firstIds),
    );
  });
});

describe('profile.sprites', () => {
  it('returns only the sprites of the profile it names', async () => {
    const mine = await createUser();
    const theirs = await createUser();
    const own = await createSpriteRow({ authorId: mine.id });
    await createSpriteRow({ authorId: theirs.id });

    const { items } = await caller(sessionFor(mine)).profile.sprites({
      handle: mine.handle,
      limit: 50,
    });

    expect(items.map((item) => item.id)).toEqual([own.id]);
  });

  it('refuses a handle nobody claimed', async () => {
    await expect(
      caller().profile.sprites({ handle: 'personne', limit: 10 }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
