import { db } from '@repo/db';
import { sprite, user } from '@repo/db/schema';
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
 */
export async function createUser(
  overrides: Partial<typeof user.$inferInsert> = {},
) {
  sequence += 1;
  const id = `test-user-${sequence}`;

  const [row] = await db
    .insert(user)
    .values({
      id,
      name: `Test ${sequence}`,
      email: `${id}@example.test`,
      emailVerified: true,
      ...overrides,
    })
    .returning();

  if (!row) {
    throw new Error('The user insert returned no row.');
  }

  return row;
}

/** A legal drawing: a diagonal, so it is neither empty nor all one colour. */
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
 * A sprite, inserted directly so the test owns `likeCount` and `createdAt` — the
 * two columns the feed's keyset is built on, and neither of which the `create`
 * procedure lets a caller choose.
 *
 * The slug comes from the sequence rather than from the title: this bypasses the
 * service that derives one, and the column is unique.
 */
export async function createSpriteRow(
  values: Partial<typeof sprite.$inferInsert> & { authorId: string },
) {
  sequence += 1;

  const [row] = await db
    .insert(sprite)
    .values({
      title: `Sprite ${sequence}`,
      slug: `sprite-${sequence}`,
      pixels: TEST_PIXELS,
      category: 'objects',
      ...values,
    })
    .returning();

  if (!row) {
    throw new Error('The sprite insert returned no row.');
  }

  return row;
}
