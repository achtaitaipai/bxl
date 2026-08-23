import {
  createTranslator,
  resolveLocale,
  type TranslationKey,
} from '@repo/i18n';
import { TRPCError } from '@trpc/server';
import { getHTTPStatusCodeFromError } from '@trpc/server/http';
import { TRPC_ERROR_CODES_BY_KEY } from '@trpc/server/rpc';
import { env } from '@repo/env/server';
import type { Context, MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createMiddleware } from 'hono/factory';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { subscriptionPaths } from '@repo/api';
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

/**
 * Requests per window, per caller.
 *
 * From the environment, defaulting to the 300 this was a constant at. What made
 * it a setting is the one caller that is legitimately shaped like the thing this
 * defends against: `pnpm test:e2e` drives the whole app from one process and one
 * address, so every spec in the suite shares a single bucket — and it was
 * already spending the whole allowance, so the next spec anyone added failed a
 * page it had nothing to do with. See `@repo/env/server`.
 */
const MAX_REQUESTS = env.TRPC_MAX_REQUESTS_PER_MINUTE;

/**
 * Subscription *opens* per window, per caller. A stable stream costs one for its
 * whole life, so this is a ceiling on reconnecting rather than on streaming.
 *
 * Counted apart from `MAX_REQUESTS` rather than exempted from it, because
 * neither of the simpler answers is right. Exempting leaves a reconnect storm
 * free — an EventSource retries every few seconds on its own, so a server
 * restart or a laptop waking up gives twenty opens a minute per tab. Sharing the
 * budget lets that storm spend the allowance the reader's *queries* need, and
 * the page then fails at everything at once.
 *
 * The refusal is also harsher here than elsewhere, which is why the number is
 * generous: a response that is not a 200 `text/event-stream` fails an
 * EventSource for good — the browser reconnects from a dropped socket, never
 * from an answer. A 429 on this path costs the reader their live updates until
 * something asks again.
 */
const MAX_STREAM_OPENS = 60;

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
const streamOpens = new Map<string, number>();

/** Where the tRPC adapter is mounted, and what a procedure path is measured from. */
const TRPC_PREFIX = '/trpc/';

/**
 * Whether this request is asking to open a live stream.
 *
 * Keyed on the procedure, read from `subscriptionPaths` — which `@repo/api`
 * derives from the router itself, so a second subscription is covered without
 * anyone remembering this file. Deliberately *not* keyed on
 * `Accept: text/event-stream`: an EventSource sends it, but so may anyone with a
 * `fetch`, and a caller could then pick which allowance to be counted against.
 *
 * A batched GET is a query batch — tRPC refuses to batch subscriptions — and
 * excluding it here is what stops `?batch=1` being that same way around.
 */
function isSubscriptionRequest(c: Context): boolean {
  if (c.req.method !== 'GET') return false;
  if (c.req.query('batch') !== undefined) return false;
  if (!c.req.path.startsWith(TRPC_PREFIX)) return false;

  return subscriptionPaths.has(c.req.path.slice(TRPC_PREFIX.length));
}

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
      streamOpens.clear();
      windowEndsAt = now + WINDOW_MS;
    }

    const key = getClientBucket(c);
    // Two counters, one window: a stream opening and a query being asked are
    // different costs and different failures, so they are not allowed to spend
    // each other's allowance.
    const streaming = isSubscriptionRequest(c);
    const counter = streaming ? streamOpens : hits;
    const ceiling = streaming ? MAX_STREAM_OPENS : MAX_REQUESTS;

    const count = (counter.get(key) ?? 0) + 1;
    counter.set(key, count);

    if (count > ceiling) {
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
