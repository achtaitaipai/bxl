import { resolve } from 'node:path';
import { workspaceRoot } from '#load-env';

/**
 * Where the SQLite database lives, and the single place that knows how to read
 * a `DATABASE_URL`.
 *
 * The defaults sit under the checkout rather than beside the process, so they
 * hold whatever directory a command is run from — and so two worktrees never
 * share rows, which is the whole reason they are absolute.
 */
export const DEFAULT_DATABASE_URL = `file:${resolve(workspaceRoot, 'data/baxel.db')}`;
export const DEFAULT_TEST_DATABASE_URL = `file:${resolve(workspaceRoot, 'data/baxel-test.db')}`;

/** What a `DATABASE_URL` opens: a file on disk, or nothing that outlives it. */
export type SqliteTarget = { kind: 'memory' } | { kind: 'file'; path: string };

const FILE_SCHEME = 'file:';

/**
 * Reads a `DATABASE_URL` the way @libsql/client will, or returns `null` when the
 * driver would refuse it.
 *
 * Deliberately not `new URL()`: the WHATWG parser rewrites `file:data/db` into
 * `file:///data/db`, turning a path inside the checkout into one at the root of
 * the filesystem. libsql takes everything after the scheme as the path instead,
 * and so does this.
 *
 * A relative path is resolved against the working directory rather than against
 * the checkout, because that is what libsql does with it — a guard that models
 * the driver differently from the driver is a guard that protects a file nobody
 * opened. The defaults above are absolute so that this rarely comes up.
 */
export function parseSqliteUrl(value: string): SqliteTarget | null {
  const trimmed = value.trim();

  if (trimmed === ':memory:') {
    return { kind: 'memory' };
  }

  if (!trimmed.startsWith(FILE_SCHEME)) {
    return null;
  }

  // Query parameters are libsql's own knobs (`?mode=`), never part of the path.
  const [raw = ''] = trimmed.slice(FILE_SCHEME.length).split('?');
  // `file:///abs/path` is the same path as `file:/abs/path` — an empty
  // authority between the two forms.
  const path = raw.startsWith('//') ? raw.slice(2) : raw;

  if (!path) {
    return null;
  }

  return { kind: 'file', path: resolve(decodeSafely(path)) };
}

function decodeSafely(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    // A stray `%` is not an escape; the path is meant literally.
    return value;
  }
}
