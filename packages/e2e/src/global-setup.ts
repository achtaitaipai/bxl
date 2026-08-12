import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';
import { parseSqliteUrl } from '@repo/env/database-url';
import { TEST_DATABASE_URL } from '@repo/env/test-database';
// Imported for `stackEnv`, but also for the `assertTestDatabaseUrl` it runs on
// the way — nothing below may touch the database before that check has passed.
import { stackEnv } from '#config';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

/**
 * Puts the test database back to migrations-plus-seed before the specs run.
 *
 * Dropped rather than deleted, which matters more than it looks: Playwright
 * starts `webServer` *before* this hook, so the server already has the file
 * open. Unlinking it would leave that process reading the old inode — a
 * database still holding whatever the previous run left, while everything here
 * writes to a new file nobody is reading. The specs would then pass or fail on
 * the state of the run before them.
 *
 * The reset is what lets them assume the seed's own feed: `@repo/seed` is
 * idempotent and skips its work as soon as one sprite exists, and nothing empties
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

  // Before the migrator, and taking drizzle's bookkeeping with it: the schema
  // then comes from the committed migrations on every run, whatever the file
  // held. Emptying it afterwards instead would leave the migrator to reconcile
  // a database built by an earlier `drizzle/` with the one there now — and a
  // migration edited in place, rather than added after, is a journal entry
  // newer than the last one recorded, so it replays `create table` against
  // tables that already exist and the run dies here.
  await dropEveryTable();
  run('@repo/db', 'db:migrate');
  run('@repo/seed', 'db:seed');
}

async function dropEveryTable(): Promise<void> {
  const target = parseSqliteUrl(TEST_DATABASE_URL);

  // libsql creates the file but not the directory holding it, and `data/` is
  // gitignored — so on a cold clone this is the first thing that has to make
  // it. `@repo/db` does the same for the app's own connection; this tier cannot
  // reuse it, since it depends on `@repo/env` and nothing else.
  if (target?.kind === 'file') {
    mkdirSync(dirname(target.path), { recursive: true });
  }

  const client = createClient({ url: TEST_DATABASE_URL });

  try {
    const { rows } = await client.execute(`
      select name from sqlite_master
      where type = 'table'
        and name not like 'sqlite_%'
    `);

    // A libsql column is `Value`, which is anything a cell can hold; these are
    // table names, and a row that somehow is not one has no statement to build.
    const names = rows
      .map((row) => row.name)
      .filter((name): name is string => typeof name === 'string');

    if (names.length === 0) return;

    // Foreign keys off for the duration, so the order the tables come back in
    // cannot decide whether this works.
    await client.execute('pragma foreign_keys = off');
    try {
      await client.batch(
        names.map((name) => `drop table "${name}"`),
        'write',
      );
    } finally {
      await client.execute('pragma foreign_keys = on');
    }
  } finally {
    client.close();
  }
}
