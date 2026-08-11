import { serve } from '@hono/node-server';
import { trpcServer } from '@hono/trpc-server';
import { appRouter, createTRPCContext } from '@repo/api';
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
import { requestLog } from '#/request-log';
import { trpcBodyLimit, trpcRateLimit } from '#/trpc-limits';

const app = new Hono();

// First, so every line logged downstream carries the request it belongs to —
// including the ones CORS rejects.
app.use('/*', requestLog);

// Above CORS rather than below it, because a preflight is answered by the CORS
// middleware itself and never reaches anything mounted after it.
app.use(
  '/*',
  secureHeaders({
    // This server answers JSON and nothing else: no markup, no scripts, no
    // subresources. Saying so is what makes the header worth having — it is the
    // instruction a browser needs if it is ever talked into rendering a
    // response as a document.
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
// database — a restart would not fix an unreachable Postgres, and an
// orchestrator that kills the app because its database blinked turns one outage
// into two.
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
    // and while the database is down every one of them would otherwise write a
    // full stack that only ever points at a socket callback. Same reasoning as
    // the pool's own error listener in @repo/db.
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

// Docker sends SIGTERM and then waits: closing the server lets in-flight
// requests finish, and closeDb() releases the pool that is otherwise still
// holding the event loop open.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    logger.info({ signal }, 'shutting down');

    if (!server) {
      // runMigrations() owns a separate pool. Let it finish; main() observes
      // this flag, closes the application pool and exits without listening.
      shutdownRequested = true;
      return;
    }

    server.close((error) => {
      if (error) logger.error({ err: error }, 'server did not close cleanly');
      // `close` takes a plain callback, so the pool has to be released on its
      // own chain: an async callback here would surface a failed closeDb()
      // through the unhandledRejection handler above, reported as a crash
      // rather than as the end of a shutdown that was going fine.
      void closeDb()
        .catch((cause: unknown) => {
          logger.error({ err: cause }, 'database pool did not close cleanly');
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
}

try {
  await main();
} catch (error) {
  logger.fatal({ err: error }, 'server failed to start');
  try {
    await closeDb();
  } catch (cause) {
    logger.error({ err: cause }, 'database pool did not close cleanly');
  }
  process.exitCode = 1;
}
