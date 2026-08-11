import { pingDb as queryDatabase } from '@repo/db';

/**
 * A probe polled every few seconds must answer within one interval: a check
 * still deciding when the next one arrives is a check that never reports. The
 * driver has no timeout of its own here — the database is a file, and a file
 * that does not answer in two seconds is not one this process should call ready.
 */
const PROBE_TIMEOUT_MS = 2_000;

/**
 * One round trip to the database, bounded. Throws when the database does not
 * answer — the caller turns that into the 503.
 */
export async function pingDb(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const expiry = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`No answer from the database in ${PROBE_TIMEOUT_MS}ms`));
    }, PROBE_TIMEOUT_MS);
  });

  try {
    await Promise.race([queryDatabase(), expiry]);
  } finally {
    // Otherwise the pending timer holds the event loop open for its full
    // duration on every successful probe, which is most of them.
    clearTimeout(timer);
  }
}
