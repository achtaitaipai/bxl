import { pool } from '@repo/db';

/**
 * Shorter than the pool's own `connectionTimeoutMillis` of 5s, on purpose: a
 * probe polled every few seconds must answer within one interval, and a check
 * still deciding when the next one arrives is a check that never reports.
 */
const PROBE_TIMEOUT_MS = 2_000;

/**
 * One round trip to Postgres, bounded. Throws when the database does not answer
 * — the caller turns that into the 503.
 */
export async function pingDb(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const expiry = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`No answer from the database in ${PROBE_TIMEOUT_MS}ms`));
    }, PROBE_TIMEOUT_MS);
  });

  try {
    await Promise.race([pool.query('select 1'), expiry]);
  } finally {
    // Otherwise the pending timer holds the event loop open for its full
    // duration on every successful probe, which is most of them.
    clearTimeout(timer);
  }
}
