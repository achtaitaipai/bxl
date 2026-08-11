import { db } from '@repo/db';
import { joke, user } from '@repo/db/schema';
import { sql } from 'drizzle-orm';

/**
 * Empties every table the migrations created, in one statement.
 *
 * Read off the catalog rather than listed by hand: a table added to `@repo/db`
 * is covered without anyone remembering to come back here. Drizzle keeps its
 * applied-migrations bookkeeping in the `drizzle` schema, so filtering on
 * `public` already leaves it alone — which is what lets `global-setup.ts`
 * migrate once for the whole run.
 */
export async function resetDb(): Promise<void> {
  const { rows } = await db.execute<{ name: string }>(sql`
    select quote_ident(table_name) as name
    from information_schema.tables
    where table_schema = 'public'
      and table_type = 'BASE TABLE'
  `);

  if (rows.length === 0) {
    return;
  }

  // CASCADE because `joke_like` references both `joke` and `user`; RESTART
  // IDENTITY for the day one of these grows a serial column. The `quote_ident`
  // above is what makes the reserved word `user` addressable.
  await db.execute(
    sql.raw(
      `truncate table ${rows.map((row) => row.name).join(', ')} restart identity cascade`,
    ),
  );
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

/**
 * A joke, inserted directly so the test owns `likeCount` and `createdAt` — the
 * two columns the feed's keyset is built on, and neither of which the `create`
 * procedure lets a caller choose.
 */
export async function createJokeRow(
  values: Partial<typeof joke.$inferInsert> & { authorId: string },
) {
  sequence += 1;

  const [row] = await db
    .insert(joke)
    .values({
      title: `Blague ${sequence}`,
      content: `Contenu ${sequence}`,
      category: 'autre',
      ...values,
    })
    .returning();

  if (!row) {
    throw new Error('The joke insert returned no row.');
  }

  return row;
}
