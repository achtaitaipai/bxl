import { env } from '@repo/env/server';
import { drizzle } from 'drizzle-orm/libsql';
import { connect } from '#connect';
import * as schema from '#schema/index';

// One connection per process, opened as the module loads. The await is what
// makes the pragmas in `connect()` apply before any query can be issued.
const client = await connect(env.DATABASE_URL);

export const db = drizzle({ client, schema });

export type Db = typeof db;

/**
 * One round trip to the database, for the readiness probe.
 *
 * The driver is not exported for it: a probe needs to know that the database
 * answers, not what is answering.
 */
export async function pingDb(): Promise<void> {
  await client.execute('select 1');
}

/**
 * Closing a local database is synchronous, but the promise is the contract the
 * server's shutdown path is built on — and the one a client that talks over a
 * socket would need. Kept, so that swapping the driver is not also a rewrite of
 * every caller.
 */
export function closeDb(): Promise<void> {
  client.close();
  return Promise.resolve();
}
