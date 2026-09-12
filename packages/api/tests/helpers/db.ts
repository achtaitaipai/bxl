import { db } from '@repo/db';
import { sprite, user, userProfile } from '@repo/db/schema';
import {
  SPRITE_LICENSE,
  SPRITE_PUBLISHED,
  searchKey,
} from '@repo/contract/sprite';
import { USER_ROLE_MODERATOR } from '@repo/contract/moderation';
import { sql } from 'drizzle-orm';

/**
 * Empties every table the migrations created.
 *
 * Read off the catalog rather than listed by hand: a table added to `@repo/db`
 * is covered without anyone remembering to come back here. The two exclusions
 * are what make that safe — SQLite has no schemas, so drizzle's own
 * `__drizzle_migrations` bookkeeping sits right beside the application's
 * tables, and emptying it would undo the single `global-setup.ts` migration for
 * every test after the first.
 */
export async function resetDb(): Promise<void> {
  const tables = await db.all<{ name: string }>(sql`
    select name from sqlite_master
    where type = 'table'
      and name not like 'sqlite_%'
      and name != '__drizzle_migrations'
  `);

  // SQLite has no CASCADE on DELETE-the-statement, only on the foreign keys, so
  // the order tables come back in would decide whether this works. Switching
  // the constraints off for the duration is what makes the order irrelevant.
  await db.run(sql`pragma foreign_keys = off`);
  try {
    for (const { name } of tables) {
      // Quoted, which is what makes the reserved word `user` addressable.
      await db.run(sql.raw(`delete from "${name}"`));
    }
  } finally {
    await db.run(sql`pragma foreign_keys = on`);
  }
}

// Unique within a test file, which is all it has to be: every file runs in its
// own process, against a database the hook before it emptied.
let sequence = 0;

/**
 * A row in `user`, written straight through drizzle.
 *
 * Not through Better Auth: `signUpEmail` hashes a password, writes an `account`
 * row and counts against the rate limiter, none of which any tRPC procedure
 * reads. The id is the only field the API ever looks at — the rest is here so
 * the row is a legal one.
 *
 * The profile beside it is written here for the same reason. In the running app
 * it is minted by a Better Auth database hook, which this bypasses — and an
 * account without one is a state the joins tolerate but no reader should ever
 * reach, so a suite full of them would be testing the fallback rather than the
 * feature. The handle is the sequence, which is unique by construction.
 */
export async function createUser(
  overrides: Partial<typeof user.$inferInsert> = {},
) {
  sequence += 1;
  // Captured before the first await: the counter is shared with the sprite
  // fixtures below, and two `createUser` calls started together would otherwise
  // both read whatever it had reached by the time their insert resolved.
  const n = sequence;
  const id = `test-user-${n}`;

  const [row] = await db
    .insert(user)
    .values({
      id,
      name: `Test ${n}`,
      email: `${id}@example.test`,
      emailVerified: true,
      ...overrides,
    })
    .returning();

  if (!row) {
    throw new Error('The user insert returned no row.');
  }

  const handle = `test-${n}`;

  await db.insert(userProfile).values({
    userId: row.id,
    handle,
    // Fixed rather than drawn: a test that asserts on an avatar should not have
    // to know what `Math.random` did.
    avatarSeed: TEST_AVATAR_SEED,
  });

  // The profile's two public fields travel with the row, so a test can assert on
  // a byline without looking the profile up again. Everything that takes this
  // value wants `user.$inferSelect`, which a wider object still satisfies.
  return { ...row, handle, avatarSeed: TEST_AVATAR_SEED };
}

/** What every fixture's generated avatar is drawn from. See `createUser`. */
export const TEST_AVATAR_SEED = 1;

/**
 * An account the app would let take a drawing out of the world.
 *
 * Written through `createUser` like any other, because that is all a moderator
 * is: `pnpm moderator <email>` sets the same column on the same row, and there
 * is no second table and no grant to record. A helper rather than the override
 * spelled out at each call site, so a suite reads « a moderator » where it means
 * one.
 */
export function createModerator(
  overrides: Partial<typeof user.$inferInsert> = {},
) {
  return createUser({ role: USER_ROLE_MODERATOR, ...overrides });
}

/**
 * A legal drawing: a diagonal, so it is neither empty nor all one colour.
 *
 * One drawing, and `sprite_pixels_unique` lets one row hold it — so this is for
 * the test that publishes once, or that never gets as far as a row. Anything
 * that wants two sprites wants `testPixels()`.
 */
export const TEST_PIXELS =
  '0-------' +
  '-0------' +
  '--0-----' +
  '---0----' +
  '----0---' +
  '-----0--' +
  '------0-' +
  '-------0';

/**
 * A legal drawing that belongs to `n` alone: the number across the top row,
 * over the body of `TEST_PIXELS`.
 *
 * The digits are what keep these apart — from each other, and from
 * `TEST_PIXELS`, whose own top row is `0-------` and so carries a `-` wherever
 * one of these carries a digit.
 */
function pixelsFor(n: number): string {
  // The last eight, so the top row is a row whatever the counter has reached.
  return String(n).padStart(8, '0').slice(-8) + TEST_PIXELS.slice(8);
}

/**
 * The next such drawing, for a test that needs one of its own.
 *
 * `sprite_pixels_unique` is why: a test that wants two sprites wants two
 * drawings, and reusing the constant would now be a CONFLICT rather than a
 * detail of the fixture.
 */
export function testPixels(): string {
  sequence += 1;

  return pixelsFor(sequence);
}

/**
 * A sprite, inserted directly so the test owns `likeCount` and `createdAt` — the
 * two columns the feed's keyset is built on, and neither of which the `create`
 * procedure lets a caller choose.
 *
 * The slug comes from the sequence rather than from the title: this bypasses the
 * service that derives one, and the column is unique. So is the drawing, which
 * is why every row gets its own rather than the shared constant — the same
 * number as the slug, so a row is the one thing under both names.
 */
/**
 * `authorId` is required and may be `null`, which is not the same as optional:
 * a sprite with nobody behind it is a real state — the drawings this gallery
 * inherited — and a fixture has to say which of the two it is rather than fall
 * into one.
 */
export async function createSpriteRow(
  values: Partial<typeof sprite.$inferInsert> & { authorId: string | null },
) {
  sequence += 1;
  const n = sequence;
  // The column's own default, read here because the licence below follows from
  // it and this insert has not reached the database yet.
  const status = values.status ?? SPRITE_PUBLISHED;
  // Read here for the same reason: the search key follows from it, and a
  // fixture given a title has to be found by it the way a created sprite is.
  const title = values.title ?? `Sprite ${n}`;

  const [row] = await db
    .insert(sprite)
    .values({
      title,
      slug: `sprite-${n}`,
      searchKey: searchKey(title),
      pixels: pixelsFor(n),
      category: 'objects',
      // Stamped the way the service stamps it, so a fixture is a row the app
      // could have written: published under the licence, or a draft under none.
      // A published sprite with an empty licence cannot happen through any
      // procedure, and a test reading one would be proving something about a
      // state that does not exist.
      license: status === SPRITE_PUBLISHED ? SPRITE_LICENSE : null,
      ...values,
    })
    .returning();

  if (!row) {
    throw new Error('The sprite insert returned no row.');
  }

  return row;
}
