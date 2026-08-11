import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';
import { TEST_DATABASE_URL } from '@repo/env/test-database';
// Imported for `stackEnv`, but also for the `assertTestDatabaseUrl` it runs on
// the way — nothing below may touch the database before that check has passed.
import { stackEnv } from '#config';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

/**
 * Puts the test database back to migrations-plus-seed before the specs run.
 *
 * Emptied rather than deleted, which matters more than it looks: Playwright
 * starts `webServer` *before* this hook, so the server already has the file
 * open. Unlinking it would leave that process reading the old inode — a
 * database still holding whatever the previous run left, while everything here
 * writes to a new file nobody is reading. The specs would then pass or fail on
 * the state of the run before them.
 *
 * The reset is what lets them assume the seed's own feed: `@repo/seed` is
 * idempotent and skips its work as soon as one joke exists, and nothing empties
 * the database between specs.
 */
export default async function globalSetup(): Promise<void> {
  const env = { ...process.env, ...stackEnv };

  const run = (filter: string, script: string) => {
    execFileSync('pnpm', ['--filter', filter, script], {
      cwd: repoRoot,
      env,
      stdio: 'inherit',
    });
  };

  // First, so that the tables the truncation reads exist even on a cold clone.
  run('@repo/db', 'db:migrate');
  await emptyEveryTable();
  run('@repo/seed', 'db:seed');
}

async function emptyEveryTable(): Promise<void> {
  const client = createClient({ url: TEST_DATABASE_URL });

  try {
    // `__drizzle_migrations` is excluded because SQLite has no schemas to keep
    // drizzle's bookkeeping out of the way: emptying it would make the migrate
    // above replay from scratch on the next run, against tables it just built.
    const { rows } = await client.execute(`
      select name from sqlite_master
      where type = 'table'
        and name not like 'sqlite_%'
        and name != '__drizzle_migrations'
    `);

    // A libsql column is `Value`, which is anything a cell can hold; these are
    // table names, and a row that somehow is not one has no statement to build.
    const names = rows
      .map((row) => row.name)
      .filter((name): name is string => typeof name === 'string');

    // Foreign keys off for the duration, so the order the tables come back in
    // cannot decide whether this works.
    await client.execute('pragma foreign_keys = off');
    try {
      await client.batch(
        names.map((name) => `delete from "${name}"`),
        'write',
      );
    } finally {
      await client.execute('pragma foreign_keys = on');
    }
  } finally {
    client.close();
  }
}
