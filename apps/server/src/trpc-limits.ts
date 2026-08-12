import {
  createTranslator,
  resolveLocale,
  type TranslationKey,
} from '@repo/i18n';
import { TRPCError } from '@trpc/server';
import { getHTTPStatusCodeFromError } from '@trpc/server/http';
import { TRPC_ERROR_CODES_BY_KEY } from '@trpc/server/rpc';
import type { Context, MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createMiddleware } from 'hono/factory';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { getClientBucket } from '#/client-ip';

/**
 * The largest body a tRPC call may carry, batch included.
 *
 * Nothing this app accepts comes close — the longest field in `@repo/contract`
 * is a 120-character title — so the number is not a product limit but the point
 * past which a request stops being one: without it a single caller can make the
 * process buffer as much memory as they care to send.
 */
const MAX_BODY_BYTES = 1024 * 1024;

/** Requests per window, per caller. */
const MAX_REQUESTS = 300;

/**
 * How long a window lasts. Also the worst-case burst: a caller who spends its
 * allowance at the end of one window and again at the start of the next gets
 * 2 × MAX_REQUESTS through in a row, which is what a fixed window costs and is
 * still a ceiling.
 */
const WINDOW_MS = 60_000;

/**
 * When the current window ends, and what has been counted inside it.
 *
 * One window for everyone rather than one per caller, so a window rolls over
 * with a single `clear()` — no sweep, no timer holding the event loop open, and
 * the map cannot hold more than one window's worth of distinct callers.
 *
 * Process-local, which is the thing to know before running more than one
 * replica: two processes mean two allowances. Correct enough for a single
 * deployment and for slowing down a script; a limit that has to hold across
 * replicas needs shared storage, the way `@repo/auth` puts its own counters in
 * the database.
 */
let windowEndsAt = 0;
const hits = new Map<string, number>();

/**
 * A fixed-window limit on /trpc/*, keyed by caller.
 *
 * Deliberately in front of the tRPC adapter rather than inside it as a
 * procedure middleware: what it is protecting against is the cost of the
 * request itself — the body read, the session lookup, the batch fanned out into
 * however many procedures — and none of that has happened yet here.
 *
 * It logs nothing. The 429 leaves through `requestLog` like every other answer,
 * which already reports a rejection at warn, and a limiter that writes its own
 * line writes one per blocked request — precisely when there are most of them.
 */
export const trpcRateLimit: MiddlewareHandler = createMiddleware(
  async (c, next) => {
    const now = Date.now();
    if (now >= windowEndsAt) {
      hits.clear();
      windowEndsAt = now + WINDOW_MS;
    }

    const key = getClientBucket(c);
    const count = (hits.get(key) ?? 0) + 1;
    hits.set(key, count);

    if (count > MAX_REQUESTS) {
      // Seconds, rounded up, so a client that honours it comes back inside the
      // next window rather than at its very edge.
      c.header('Retry-After', String(Math.ceil((windowEndsAt - now) / 1000)));
      return trpcError(c, 'TOO_MANY_REQUESTS');
    }

    await next();
  },
);

/** Caps the body of a tRPC call before anything reads it. */
export const trpcBodyLimit: MiddlewareHandler = bodyLimit({
  maxSize: MAX_BODY_BYTES,
  onError: (c) => trpcError(c, 'PAYLOAD_TOO_LARGE'),
});

/**
 * What each refusal says, in the caller's language. Paired with the tRPC code
 * rather than passed alongside it, so the two cannot be mismatched at a call
 * site — and so both keys stay literal, which is what lets `t` check that
 * neither message takes a placeholder.
 */
const MESSAGES = {
  TOO_MANY_REQUESTS: 'error.rateLimited',
  PAYLOAD_TOO_LARGE: 'error.payloadTooLarge',
} as const satisfies Record<string, TranslationKey>;

/**
 * The answer tRPC would have written, had the request reached it.
 *
 * Both refusals happen above the adapter, so nothing has produced the envelope
 * the client parses — and a plain `{ error: '...' }` reaches it as "unable to
 * transform response", losing both the status and the sentence. This is that
 * envelope, built from tRPC's own code and status tables so it cannot drift
 * from the shape the client expects. A batched call gets the same object
 * applied to every procedure in it, which is what `httpBatchLink` does with any
 * response that is not an array.
 *
 * `apps/web` only shows a server's own wording for the codes it lists in
 * `utils/api-error.ts` — both of these are in it.
 */
function trpcError(c: Context, code: keyof typeof MESSAGES): Response {
  // Negotiated per request, for the same reason the tRPC context negotiates it:
  // one process here answers everyone.
  const t = createTranslator(resolveLocale(c.req.header('accept-language')));
  const error = new TRPCError({ code, message: t(MESSAGES[code]) });
  const httpStatus = getHTTPStatusCodeFromError(error);

  return c.json(
    {
      error: {
        message: error.message,
        code: TRPC_ERROR_CODES_BY_KEY[code],
        data: { code, httpStatus },
      },
    },
    httpStatus as ContentfulStatusCode,
  );
}
