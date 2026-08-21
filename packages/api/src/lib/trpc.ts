import type { Session } from '@repo/auth';
import { USER_ROLE_MODERATOR } from '@repo/contract/moderation';
import { db } from '@repo/db';
import { user } from '@repo/db/schema';
import { eq } from 'drizzle-orm';
// `t` is aliased: it is the tRPC builder below.
import {
  createTranslator,
  DEFAULT_LOCALE,
  t as translate,
  type Locale,
} from '@repo/i18n';
import { getRequestContext, logger, runWithRequestContext } from '@repo/logger';
import { initTRPC, TRPCError } from '@trpc/server';

// The context is built by the HTTP server and injected here, so this package
// never touches the server runtime — the session is resolved there and passed in
// rather than looked up from this side. The locale arrives the same way, off the
// request's `Accept-Language`.
export function createTRPCContext({
  headers,
  session,
  locale = DEFAULT_LOCALE,
}: {
  headers: Headers;
  session: Session | null;
  locale?: Locale;
}) {
  // Bound to the request rather than read from `@repo/i18n`'s module-level
  // store: that store holds one locale for the whole process, which is right in
  // a browser and wrong in a server answering several languages at once.
  //
  // This is why `t` is on the context when the logger deliberately is not. The
  // logger needs nothing per-request that `@repo/logger` cannot read back out
  // of its own AsyncLocalStorage; a translator needs the negotiated locale, and
  // `@repo/i18n` cannot reach for a store of its own without ceasing to be the
  // leaf that the browser imports.
  return { headers, session, locale, t: createTranslator(locale) };
}

export type Context = Awaited<ReturnType<typeof createTRPCContext>>;

const t = initTRPC.context<Context>().create({
  // Anything that is not a TRPCError — a driver error, a null dereference — is
  // wrapped as INTERNAL_SERVER_ERROR with its original message left intact, and
  // the client renders that message to the visitor. A `SQLITE_BUSY`, or a
  // `UNIQUE constraint failed: sprite.slug`, would name our driver and our
  // tables on screen. Every other code carries wording we wrote on purpose, so
  // only this one is replaced; the real message is still in the server's
  // `onError`.
  // The request's own translator when there is a context, the process-wide one
  // when building it is what failed.
  errorFormatter: ({ shape, error, ctx }) =>
    error.code === 'INTERNAL_SERVER_ERROR'
      ? { ...shape, message: (ctx?.t ?? translate)('error.internal') }
      : shape,

  // What keeps a live stream alive through everything between a browser and
  // this process that reaps a connection which has sent nothing: a load
  // balancer's idle timeout, nginx's `proxy_read_timeout`, a NAT forgetting its
  // mapping. The ping is a comment frame, so it costs a few bytes and carries no
  // event.
  sse: {
    ping: { enabled: true, intervalMs: 15_000 },
    client: {
      // The other half, and the one pings cannot cover: a connection that is
      // gone in a way neither end's socket has noticed — a laptop that slept, a
      // network that changed under a live TCP session. Three missed pings and
      // the client tears the stream down and opens a new one with the id of the
      // last event it saw, so nothing is lost by giving up early.
      //
      // Must stay above `ping.intervalMs`: tRPC throws when the stream is built
      // rather than reconnecting in a loop, which is the good failure.
      reconnectAfterInactivityMs: 45_000,
    },
  },
});

export const router = t.router;

// The client batches, so one HTTP request carries several procedures and the
// server's request line can only ever report their total. This is the missing
// half: which procedure, how long it took, and whether it answered.
const observed = t.middleware(({ next, path, type }) => {
  const start = performance.now();
  const parent = getRequestContext();

  const run = async () => {
    // tRPC turns a downstream throw into `ok: false` rather than propagating
    // it, so the outcome is readable here without catching anything. The error
    // itself is logged by the server's `onError`; only its code is worth
    // repeating.
    const result = await next();

    // A subscription's resolver hands back a generator whose body has not run,
    // so the await above measured how long it took to *create* one — a number
    // in the region of zero that would read as a procedure answering fast. What
    // is worth saying here is that a stream opened; nothing else about it is
    // knowable yet, and its failures arrive later, through the adapter's own
    // `onError`.
    if (type === 'subscription') {
      logger.debug({ path, type, ok: result.ok }, 'subscription opened');
      return result;
    }

    logger.debug(
      {
        path,
        type,
        ms: Math.round(performance.now() - start),
        ok: result.ok,
        ...(result.ok ? {} : { code: result.error.code }),
      },
      'procedure',
    );
    return result;
  };

  // A batch resolves its procedures concurrently inside the single store the
  // server opened, so the name goes into a nested store of its own — writing it
  // to the shared one would let two procedures overwrite each other's.
  return parent
    ? runWithRequestContext({ ...parent, procedure: path }, run)
    : run();
});

export const publicProcedure = t.procedure.use(observed);

// Narrows `session` to non-null for every downstream resolver.
export const protectedProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({ code: 'UNAUTHORIZED' });
  }
  return next({ ctx: { ...ctx, session: ctx.session } });
});

/**
 * …and narrows further to a caller the **database** says is a moderator.
 *
 * The one read in this package that goes back to `user` for something the
 * session already carries, and `session.cookieCache` is the whole reason.
 * Better Auth signs a copy of the row into a second cookie and answers from it
 * for five minutes without touching the table — which is a window this app
 * accepts everywhere else, including for deciding what a page *shows*: see
 * `readerFrom` in `features/sprite/visibility`. It is not a window to accept
 * for deciding who may take somebody's drawing out of the world. A role taken
 * back has to bite on the next request, not on the next quarter of an hour.
 *
 * One lookup by primary key, on mutations nobody calls in a loop. Every other
 * procedure on this server still answers from the cookie.
 *
 * `FORBIDDEN` rather than `UNAUTHORIZED`: the caller is signed in and is
 * somebody, they are simply not this. And no message, because there is no
 * sentence to show a reader who was never offered the control — the browser
 * draws it off the same role, so reaching here means the request was not made
 * by the interface.
 */
export const moderatorProcedure = protectedProcedure.use(
  async ({ ctx, next }) => {
    const [row] = await db
      .select({ role: user.role })
      .from(user)
      .where(eq(user.id, ctx.session.user.id))
      .limit(1);

    if (row?.role !== USER_ROLE_MODERATOR) {
      throw new TRPCError({ code: 'FORBIDDEN' });
    }

    return next();
  },
);
