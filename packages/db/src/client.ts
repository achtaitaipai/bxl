import { env } from '@repo/env/server';
import { drizzle } from 'drizzle-orm/libsql';
import { connect } from '#connect';
import * as schema from '#schema/index';

// One connection per process, opened as the module loads. The await is what
// makes the pragmas in `connect()` apply before any query can be issued.
const client = await connect(env.DATABASE_URL);

const database = drizzle({ client, schema });

/**
 * The queue every transaction of this process passes through.
 *
 * SQLite admits one writer at a time, and the local driver is synchronous — so
 * two overlapping transactions in one process are not slow, they deadlock: the
 * second blocks the thread waiting for a lock the first can only release by
 * resuming on that same thread. It waits out the whole busy timeout and fails
 * anyway, having frozen the server for the duration.
 *
 * So they are queued rather than allowed to collide. Nothing is given up: the
 * database was going to serialise them either way, and this only moves the
 * waiting into the event loop — where the process can still answer a read —
 * instead of onto a blocked thread. The busy timeout in `connect()` is then
 * left for the contention it can actually help with, which is another process.
 *
 * Chained on the *settled* promise: a transaction that throws is still one that
 * released the lock, and the next writer must not inherit its rejection.
 */
let writes: Promise<unknown> = Promise.resolve();

// Bound before the assignment below replaces it, so this is the real one.
const openTransaction = database.transaction.bind(database);

// Wrapped on the instance rather than offered as a helper beside it: a call
// site reaching for `db.transaction` directly would leave the queue silently,
// and there would be nothing to notice.
database.transaction = (callback, config) => {
  const run = writes.then(() => openTransaction(callback, config));

  writes = run.catch(() => undefined);

  return run;
};

export const db = database;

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
