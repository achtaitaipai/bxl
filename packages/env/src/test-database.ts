import { basename, extname } from 'node:path';
import '#load-env';
import {
  DEFAULT_DATABASE_URL,
  DEFAULT_TEST_DATABASE_URL,
  parseSqliteUrl,
} from '#database-url';

const configured = process.env.TEST_DATABASE_URL?.trim();

export const TEST_DATABASE_URL = configured || DEFAULT_TEST_DATABASE_URL;

/**
 * Refuses a test database that could be someone's real one.
 *
 * Both tiers wipe every table they find, so this runs before any of them
 * touches the file. Two independent checks, because either alone has a hole: a
 * name can carry a `test` marker and still be the file `pnpm dev` writes to.
 */
export function assertTestDatabaseUrl(
  testDatabaseUrl: string,
  applicationDatabaseUrl: string | undefined = process.env.DATABASE_URL,
): void {
  const testDatabase = parseSqliteUrl(testDatabaseUrl);

  if (!testDatabase) {
    throw new Error(
      'TEST_DATABASE_URL must be a libsql URL: `file:<path>` or `:memory:`.',
    );
  }

  // Nothing to protect: an in-memory database is discarded with the process
  // that opened it, and no path can collide with it.
  if (testDatabase.kind === 'memory') {
    return;
  }

  const name = basename(testDatabase.path, extname(testDatabase.path));

  if (!/(^|[_-])test($|[_-])/i.test(name)) {
    throw new Error(
      'TEST_DATABASE_URL must identify a test database. ' +
        'Its file name must contain a standalone "test" marker.',
    );
  }

  const applicationDatabase = parseSqliteUrl(
    applicationDatabaseUrl?.trim() || DEFAULT_DATABASE_URL,
  );

  if (
    applicationDatabase?.kind === 'file' &&
    applicationDatabase.path === testDatabase.path
  ) {
    throw new Error(
      'TEST_DATABASE_URL points at the same database as DATABASE_URL. ' +
        'Destructive test setup is refusing to run.',
    );
  }
}
