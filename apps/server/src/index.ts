import { serve } from '@hono/node-server';
import { trpcServer } from '@hono/trpc-server';
import {
  abortSubscriptions,
  appRouter,
  createTRPCContext,
  startSpriteEmbedding,
  startTitleTagging,
} from '@repo/api';
import { auth, CLIENT_IP_HEADER } from '@repo/auth';
import { closeDb, runMigrations } from '@repo/db';
import { env } from '@repo/env/server';
import { resolveLocale } from '@repo/i18n';
import { logger, setRequestContext } from '@repo/logger';
import { getHTTPStatusCodeFromError } from '@trpc/server/http';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { getClientAddress } from '#/client-ip';
import { pingDb } from '#/ready';
import { CRAWL_PATHS, crawl } from '#/crawl';
import {
  PREVIEW_IMAGE_PATH,
  PREVIEW_PATH,
  preview,
  previewImageHeaders,
  previewRateLimit,
} from '#/preview';
import { requestLog } from '#/request-log';
import { trpcBodyLimit, trpcRateLimit } from '#/trpc-limits';

const app = new Hono();

// First, so every line logged downstream carries the request it belongs to —
// including the ones CORS rejects.
app.use('/*', requestLog);

// Above `secureHeaders`, which is the only place it works: it relaxes one of
// that middleware's headers for one path, and a middleware's work after
// `await next()` runs outermost-last. See `#/preview`.
app.use(PREVIEW_IMAGE_PATH, previewImageHeaders);

// Above CORS rather than below it, because a preflight is answered by the CORS
// middleware itself and never reaches anything mounted after it.
app.use(
  '/*',
  secureHeaders({
    // This server answers JSON, and one document that is markup on purpose —
    // the link preview under /s/*, which carries no script, no stylesheet and
    // no subresource of its own precisely so that this policy can stay as
    // strict as it was written. Saying so is what makes the header worth
    // having: it is the instruction a browser needs if it is ever talked into
    // rendering a response as a document, and the one page here that *is* a
    // document is covered by it rather than excepted from it.
    contentSecurityPolicy: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'none'"],
    },
    // Hono's default is SAMEORIGIN; there is no origin that should be framing
    // an API. Belt and braces with `frame-ancestors` above, for the browsers
    // that still read this one first.
    xFrameOptions: 'DENY',
    // Deliberately without `includeSubDomains`: it is sticky for the whole
    // max-age and speaks for hosts this server knows nothing about — a sibling
    // subdomain still on HTTP would go dark for a year with no way to undo it
    // from here. Add it once every host under the domain is HTTPS.
    strictTransportSecurity: 'max-age=31536000',
    // Ignored for the web app's own calls — CORP is checked on no-cors
    // subresource loads, and a tRPC request is a CORS fetch — so this only ever
    // costs a page that tries to <img src> or <script src> a JSON endpoint,
    // which is the case worth blocking.
    crossOriginResourcePolicy: 'same-origin',
  }),
);

// The web app runs on a different origin in dev, so tRPC needs CORS.
app.use(
  '/*',
  cors({
    origin: env.CORS_ORIGIN,
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    // Better Auth returns the retry delay of a 429 in the first; the tRPC
    // limiter uses the standard header for the same thing, which is not on the
    // CORS safelist either. Without naming them here, CORS hides both from the
    // browser.
    exposeHeaders: ['X-Retry-After', 'Retry-After'],
    // Every mutation is a cross-origin POST carrying `content-type:
    // application/json`, so the browser preflights it. Without this header the
    // spec caches that preflight for five seconds, which buys an extra
    // round-trip on nearly every one. Browsers clamp to their own ceiling —
    // two hours on Chrome, twenty-four on Firefox — so a CORS change here takes
    // that long to reach a tab that already asked.
    maxAge: 86400,
    credentials: true,
  }),
);

// Liveness: is this process alive. Deliberately answers nothing about the
// database — a restart would not fix a database this process cannot read, and
// an orchestrator that kills the app over it turns one outage into two.
app.get('/health', (c) => c.json({ status: 'ok' }));

// Readiness: can this process serve. The database is the one dependency it
// cannot answer a request without, so this is where the check belongs, and a 503
// here takes the instance out of rotation without taking it down.
app.get('/ready', async (c) => {
  try {
    await pingDb();
    return c.json({ status: 'ready' });
  } catch (error) {
    // The message and the code, not `{ err }`: a probe fires every few seconds,
    // and while the database is unreachable every one of them would otherwise
    // write a full stack that says nothing the message does not.
    const { code } = error as Error & { code?: string };
    logger.warn(
      { reason: error instanceof Error ? error.message : String(error), code },
      'readiness check failed',
    );
    return c.json({ status: 'unavailable' }, 503);
  }
});

// Better Auth owns every route under its base path.
app.on(['GET', 'POST'], '/api/auth/*', (c) => {
  // Its rate limiter keys on the address in CLIENT_IP_HEADER and nothing else,
  // so this is where the address gets decided — the handler takes a `Request`
  // and has no socket to ask. `set`, never `append`: a caller may well have
  // sent this header itself, and the whole value of resolving the address here
  // is that whatever they sent does not survive.
  const headers = new Headers(c.req.raw.headers);
  headers.set(CLIENT_IP_HEADER, getClientAddress(c) ?? '');
  return auth.handler(new Request(c.req.raw, { headers }));
});

// The link preview of a sprite, which a proxy sends here for crawlers alone —
// see `apps/server/src/preview.ts` and the matcher in `deploy/caddy/Caddyfile`.
// Above the tRPC mount and outside its limiter: these are public GETs holding
// no session, read once per shared address, and an unfurler counted against the
// same bucket as a person browsing would be a card that silently stops
// rendering on the day a link does well.
//
// A bucket of their own rather than none, though, and below `secureHeaders` so
// that a refusal carries them too: drawing one picture blocks this process's
// event loop for as long as it takes, and these are the only addresses here
// that will do real work for anybody who asks. See `#/preview`.
app.use(PREVIEW_PATH, previewRateLimit);
app.route('/', preview);

// What a search engine asks for first, sent here by the same proxy for the same
// reason — see `apps/server/src/crawl.ts`. Under the preview's limiter and in
// its bucket: the sitemap reads every published row, and a crawler that asks
// for these two is the one about to ask for the documents above.
for (const path of CRAWL_PATHS) app.use(path, previewRateLimit);
app.route('/', crawl);

// Rate limit first: it is the cheapest refusal there is, and the body a caller
// sent is worth counting against them whether or not it fits. Better Auth runs
// its own limiter over /api/auth/*, which is why neither is mounted globally.
app.use('/trpc/*', trpcRateLimit, trpcBodyLimit);

app.use(
  '/trpc/*',
  trpcServer({
    router: appRouter,
    createContext: async (opts) => {
      const headers = opts.req.headers;
      // Resolved here so @repo/api stays free of the auth runtime.
      const session = await auth.api.getSession({ headers });
      // Stamped onto the store the request log opened, for the same reason the
      // lookup itself lives here rather than in @repo/api.
      setRequestContext({ userId: session?.user.id });
      // Negotiated per request: the process-wide locale of @repo/i18n is a
      // browser notion, and one process here answers everyone.
      const locale = resolveLocale(headers.get('accept-language'));
      return createTRPCContext({ headers, session, locale });
    },
    // tRPC answers the client on its own; without this the server side of a
    // failure is silent, including the throws @repo/api calls impossible.
    onError: ({ error, path, type }) => {
      const fields = { path, type, code: error.code };
      if (getHTTPStatusCodeFromError(error) >= 500) {
        logger.error({ ...fields, err: error }, 'trpc failed');
      } else {
        logger.warn(fields, 'trpc rejected');
      }
    },
  }),
);

// Anything that escapes a handler — a throw from Better Auth's, say, which
// tRPC's own onError never sees.
app.onError((error, c) => {
  logger.error({ err: error }, 'unhandled request error');
  return c.json({ error: 'Internal Server Error' }, 500);
});

// Registered before anything below can block, because migrating is the one part
// of startup that takes real time: a SIGTERM arriving during it must stop the
// server from opening its port without interrupting a schema change halfway.
let server: ReturnType<typeof serve> | undefined;
let shutdownRequested = false;
let stopPasses: (() => void)[] = [];

/**
 * How long a stream that does not take its abort gets before its socket is
 * taken from it.
 *
 * Below Docker's own grace period, so this process decides how it leaves rather
 * than being killed while deciding.
 */
const SHUTDOWN_GRACE_MS = 5_000;

// Docker sends SIGTERM and then waits: closing the server lets in-flight
// requests finish, and closeDb() releases the database connection that is
// otherwise still holding the event loop open.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    logger.info({ signal }, 'shutting down');

    // Before `server.close()`, so the live streams end on purpose rather than
    // by having their sockets pulled: the generators reach their own cleanup
    // and the bus drops the listeners it was holding for each reader.
    //
    // Measured, because the obvious worry turns out not to be the real one:
    // `close()` here returns within a second whether or not this line runs, so
    // an SSE stream does not in fact hold the process open — `@hono/node-server`
    // takes those sockets down with it. That is the adapter's behaviour, not a
    // guarantee of the API, which is reason enough to say what should happen
    // rather than to depend on it happening anyway.
    //
    // Aborted rather than returned from, and this part is visible to readers: a
    // bare socket close is what a browser reconnects from, while a tRPC `return`
    // event is what it reads as the subscription being over for good. A deploy
    // should not sign everyone out of their notifications.
    abortSubscriptions();

    // Between two batches at the latest; what is left is found again at boot.
    for (const stop of stopPasses) stop();

    if (!server) {
      // runMigrations() owns a separate connection. Let it finish; main()
      // observes this flag, closes the application's and exits without
      // listening.
      shutdownRequested = true;
      return;
    }

    // For the connection `close()` *does* wait on: a keep-alive socket with no
    // request on it, which is the classic reason a Node server outlives its
    // last response. It has never fired in this app; it is here so that the day
    // one does, the process still leaves on its own terms rather than on a
    // SIGKILL. `unref` so the timer is not itself a reason to stay up.
    const force = setTimeout(() => {
      logger.warn('shutdown grace expired, closing remaining connections');
      // Feature-checked rather than cast: `serve()` is typed as an HTTP/1 or an
      // HTTP/2 server, and only the first has this method. This process is the
      // first — nothing here negotiates h2 — and asking is both honest about
      // that and free.
      if (server && 'closeAllConnections' in server) {
        server.closeAllConnections();
      }
    }, SHUTDOWN_GRACE_MS);
    force.unref();

    server.close((error) => {
      clearTimeout(force);
      if (error) logger.error({ err: error }, 'server did not close cleanly');
      // `close` takes a plain callback, so the database has to be released on
      // its own chain: an async callback here would surface a failed closeDb()
      // through the unhandledRejection handler above, reported as a crash
      // rather than as the end of a shutdown that was going fine.
      void closeDb()
        .catch((cause: unknown) => {
          logger.error({ err: cause }, 'database did not close cleanly');
        })
        .finally(() => process.exit(error ? 1 : 0));
    });
  });
}

// The process is going down either way; the point is that it leaves a formatted
// line behind rather than an unhandled stack on stderr, or nothing at all.
// Above the await below for the same reason the signal handlers are: startup
// blocks on the migration, and a throw arriving during it would otherwise find
// no handler registered yet.
process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'uncaught exception');
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'unhandled rejection');
  process.exit(1);
});

async function main(): Promise<void> {
  if (env.RUN_MIGRATIONS_ON_BOOT) {
    // Before the port opens, and fatal if it fails: serving requests against a
    // database whose shape this build does not expect is worse than not serving
    // at all, and an orchestrator restarting a crashed container is a better
    // outcome than one routing traffic to a broken one.
    await runMigrations();
  }

  if (shutdownRequested) {
    await closeDb();
    return;
  }

  server = serve({ fetch: app.fetch, port: env.SERVER_PORT }, (info) => {
    logger.info({ port: info.port }, 'server listening');
  });

  // After the port: nobody should wait on it, and it waits on nothing here.
  stopPasses = [startSpriteEmbedding(), startTitleTagging()];
}

try {
  await main();
} catch (error) {
  logger.fatal({ err: error }, 'server failed to start');
  try {
    await closeDb();
  } catch (cause) {
    logger.error({ err: cause }, 'database did not close cleanly');
  }
  process.exitCode = 1;
}
