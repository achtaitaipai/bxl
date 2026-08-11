import { env } from '@repo/env/server';
import { logger } from '@repo/logger';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '#schema/index';

// One pool per process. It keeps the event loop alive until `closeDb()` runs.
export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  // `max` and `idleTimeoutMillis` are the driver's own defaults, written down:
  // how many connections this process is allowed to hold is a deployment
  // decision, and it should be readable here rather than in pg's source. Raise
  // `max` only against what the database actually allows — every replica of
  // this app opens its own pool, and Postgres' `max_connections` is shared.
  max: 10,
  idleTimeoutMillis: 10_000,
  // The driver's default is to wait forever, which turns an unreachable
  // database into requests that hang until the client gives up rather than
  // into a 500 the logs can show.
  connectionTimeoutMillis: 5_000,
  // Sent to the backend at connection time, so it bounds the query where it
  // runs. The driver cannot do this on its own: dropping a socket leaves the
  // statement executing, still holding its locks. Anything slower than this is
  // a bug rather than a slow page.
  statement_timeout: 15_000,
});

// A pooled connection that dies while idle — a Postgres restart, a failover, a
// load balancer culling the socket — has no query left to reject, so pg reports
// it on the pool itself. Node rethrows an unhandled `error` event, so without
// this listener a routine restart of the database reaches `uncaughtException`
// and takes the process down with it. pg has already discarded the dead client
// by the time this runs; the next query opens a fresh one.
pool.on('error', (error) => {
  // Not `{ err: error }` as everywhere else: pg hangs the whole Client off this
  // one, and pino serialises an error's own properties — four kilobytes of
  // socket internals per event, for a stack that only ever points at a socket
  // callback. The message and the code (a SQLSTATE like 57P01, or a Node errno
  // like ECONNRESET) are the whole of what this says.
  const { code } = error as Error & { code?: string };
  logger.error({ reason: error.message, code }, 'idle database client errored');
});

export const db = drizzle({ client: pool, schema });

export type Db = typeof db;

export async function closeDb(): Promise<void> {
  await pool.end();
}
