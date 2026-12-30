import { logger } from '@repo/logger';

/** New work is found within the hour. */
const PASS_INTERVAL_MS = 60 * 60_000;
/** After a failure, most often a service still starting beside this process. */
const RETRY_INTERVAL_MS = 5 * 60_000;

/**
 * Runs `work` for as long as the server is up, one pass at a time, and returns
 * what stops it. `work` finds for itself what is waiting and answers how much of
 * it was done, so a pass that fails loses nothing: the next finds the rest.
 */
export function startPasses(
  name: string,
  work: (signal: AbortSignal) => Promise<number>,
): () => void {
  const stopped = new AbortController();
  let timer: NodeJS.Timeout | undefined;

  const pass = async () => {
    let next = PASS_INTERVAL_MS;
    try {
      const total = await work(stopped.signal);
      if (total > 0) logger.info({ total }, `${name} for the search`);
    } catch (error) {
      logger.warn({ err: error }, `${name} for the search: failed`);
      next = RETRY_INTERVAL_MS;
    }

    if (stopped.signal.aborted) return;
    timer = setTimeout(() => void pass(), next);
    timer.unref();
  };

  void pass();

  return () => {
    stopped.abort();
    clearTimeout(timer);
  };
}
