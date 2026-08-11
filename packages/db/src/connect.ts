import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createClient, type Client } from '@libsql/client';
import { parseSqliteUrl } from '@repo/env/database-url';

/**
 * Opens the database at `url`, ready to be queried.
 *
 * Everything a connection needs before its first statement lives here, so the
 * app's client and the migrator's cannot drift apart on any of it.
 */
export async function connect(url: string): Promise<Client> {
  const target = parseSqliteUrl(url);

  if (!target) {
    throw new Error(`Not a libsql URL: ${url}`);
  }

  // libsql creates the file but not the directory holding it, and `data/` is
  // gitignored — so on a fresh clone the first connection is the one that has
  // to make it.
  if (target.kind === 'file') {
    mkdirSync(dirname(target.path), { recursive: true });
  }

  const client = createClient({ url });

  // Written down rather than inherited: libsql turns foreign keys on by default
  // where stock SQLite leaves them off, and every `on delete cascade` in the
  // schema is silently a no-op without this. A default that another driver does
  // not share is not something to rely on.
  await client.execute('pragma foreign_keys = on');
  // Readers no longer block on the writer — the like counter is updated on a
  // row the feed is reading at the same moment. Recorded in the file itself, so
  // this only ever does work once.
  await client.execute('pragma journal_mode = wal');

  return client;
}
