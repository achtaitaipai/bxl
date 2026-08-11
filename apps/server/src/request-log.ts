import { randomUUID } from 'node:crypto';
import { logger, runWithRequestContext } from '@repo/logger';
import { createMiddleware } from 'hono/factory';

// Reused when the caller already sent one — that is what makes a line here
// joinable with the access log of the proxy in front, and with the client that
// generated it.
const REQUEST_ID_HEADER = 'x-request-id';

// A load balancer polls it every few seconds; at info it would drown everything
// else worth reading.
const QUIET_PATHS = new Set(['/health', '/ready']);

/**
 * Opens the request store and logs one line per request on the way out. Mounted
 * first, before CORS, so that everything downstream — including a rejected
 * preflight — is inside the store and shows up in the log.
 */
export const requestLog = createMiddleware(async (c, next) => {
  const requestId = c.req.header(REQUEST_ID_HEADER) ?? randomUUID();
  const start = performance.now();

  await runWithRequestContext({ requestId }, async () => {
    await next();

    c.header(REQUEST_ID_HEADER, requestId);

    const fields = {
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      ms: Math.round(performance.now() - start),
    };

    // Split by whose fault it is: a 5xx is ours and should be able to raise an
    // alert on its own, a 4xx is the caller's and is already the answer it got.
    if (QUIET_PATHS.has(c.req.path)) {
      logger.debug(fields, 'request');
    } else if (c.res.status >= 500) {
      logger.error(fields, 'request failed');
    } else if (c.res.status >= 400) {
      logger.warn(fields, 'request rejected');
    } else {
      logger.info(fields, 'request');
    }
  });
});
