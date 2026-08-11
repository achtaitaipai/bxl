import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';
import { parseSqliteUrl } from '@repo/env/database-url';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { TEST_DATABASE_URL } from '#tests/env';

// packages/api/tests/ -> packages/db/drizzle
const migrationsFolder = fileURLToPath(
  new URL('../../db/drizzle', import.meta.url),
);

/**
 * Builds the test database from scratch, once per run.
 *
 * Deleted first rather than migrated in place: this is what the throwaway
 * container used to be. A run always starts from the committed schema and
 * nothing else, so a migration abandoned halfway through a previous run cannot
 * survive into this one. `beforeEach` empties the tables from here on.
 *
 * Deliberately not through `@repo/db`: importing it would build the app's
 * singleton connection here in the Vitest main process — one nobody closes,
 * pointed at whatever `@repo/env/server` resolved rather than at the constant
 * the workers agree on.
 */
export async function setup(): Promise<void> {
  if (!existsSync(`${migrationsFolder}/meta/_journal.json`)) {
    throw new Error(
      `No drizzle journal under ${migrationsFolder} — has packages/db moved?`,
    );
  }

  const target = parseSqliteUrl(TEST_DATABASE_URL);

  if (target?.kind === 'file') {
    // The write-ahead log and its shared-memory index are as much the database
    // as the file itself: leaving them behind restores the rows just deleted.
    for (const suffix of ['', '-wal', '-shm']) {
      rmSync(`${target.path}${suffix}`, { force: true });
    }
    mkdirSync(dirname(target.path), { recursive: true });
  }

  const client = createClient({ url: TEST_DATABASE_URL });

  try {
    await client.execute('pragma journal_mode = wal');
    await migrate(drizzle({ client }), { migrationsFolder });
  } finally {
    client.close();
  }
}
