import '#load-env';
import { createEnv } from '@t3-oss/env-core';
import { z } from 'zod';
import { DEFAULT_DATABASE_URL, parseSqliteUrl } from '#database-url';
import { SERVER_PORT, WEB_PORT } from '#ports';

// NODE_ENV is in the schema below, but the schema has to exist before anything
// is parsed — so the raw value is what decides which defaults there are.
const isProduction = process.env.NODE_ENV === 'production';

/**
 * A default that is only ever right on a developer's machine.
 *
 * Kept in development, where it is what makes a fresh clone run. Dropped in
 * production, where shipping it is the whole problem: a fallback that points
 * at localhost fails late and vaguely — a request that never connects, an
 * origin that rejects every browser — while the missing variable it stands for
 * is named on the first line of the log. Same reasoning as BETTER_AUTH_SECRET,
 * which has no default at all because there is no machine where a shared
 * secret is right.
 */
// A union rather than `z.ZodURL` alone: DATABASE_URL is a path now, and a URL
// check is the wrong one for it. Widen this again the day a third shape needs
// the same treatment — zod's format schemas do not share a base class to name.
const localOnly = (schema: z.ZodURL | z.ZodString, value: string) =>
  isProduction ? schema : schema.default(value);

// `file:./data/baxel.db` is a URL only in the loosest sense — no authority, and
// a path that means something relative to the process. `z.url()` is the wrong
// check for it, so the driver's own reading is the check instead.
const sqliteUrl = z.string().refine((value) => parseSqliteUrl(value) !== null, {
  message: 'must be a libsql URL: `file:<path>` or `:memory:`',
});

export const env = createEnv({
  server: {
    // A port is a property of wherever this runs, not of the environment.
    SERVER_PORT: z.coerce.number().default(SERVER_PORT),
    WEB_PORT: z.coerce.number().default(WEB_PORT),
    // The two localhost defaults below are built from the ports in `#ports`,
    // so a port moved in the root .env moves everything that points at it.
    CORS_ORIGIN: localOnly(z.url(), `http://localhost:${WEB_PORT}`),
    // Read server-side too: the public URL the server is reachable at.
    PUBLIC_SERVER_URL: localOnly(z.url(), `http://localhost:${SERVER_PORT}`),
    // A path inside the checkout, so a fresh clone has a database as soon as it
    // has run the migrations — and each worktree has its own. See `#database-url`.
    DATABASE_URL: localOnly(sqliteUrl, DEFAULT_DATABASE_URL),
    // Deliberately has no default: a fallback secret would silently ship to
    // production. Generate one with `openssl rand -base64 32`.
    BETTER_AUTH_SECRET: z.string().min(32),
    // How many reverse proxies sit in front of the server. Both rate limiters —
    // this app's over /trpc/*, Better Auth's over /api/auth/* — are keyed per
    // caller, and the caller's address is only recoverable from
    // `X-Forwarded-For` by counting entries in from the right: the leftmost is
    // whatever the client felt like sending. 0 ignores the header and uses the
    // socket, which is right with nothing in front and puts every caller in one
    // bucket behind a proxy. See apps/server/README.md.
    TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
    // Whether the browser treats the web app and the API as one site. `lax`
    // covers same-origin and sibling subdomains alike; only a genuinely
    // cross-site pair needs `none`, and browsers ignore that without HTTPS.
    // Wrong here and every request arrives signed out. See packages/auth/README.md.
    AUTH_COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    // Whether the server applies pending migrations before it starts serving.
    // Off by default: with several replicas booting at once they would migrate
    // concurrently, and drizzle takes no advisory lock. Leave it off and run
    // `node dist/migrate.mjs` as a release step; turn it on for a single-process
    // deployment, where one command starting a working app is worth more.
    RUN_MIGRATIONS_ON_BOOT: z.stringbool().default(false),
    // Where the committed SQL lives, for the cases where it is not next to the
    // source: `apps/server`'s bundle inlines @repo/db, so nothing there can
    // resolve `packages/db/drizzle` on its own. The image sets this.
    DRIZZLE_MIGRATIONS_DIR: z.string().optional(),
    // Pino's levels, in order. `debug` adds the request line for /health and
    // the body of every outgoing mail, which is why it is not the default.
    LOG_LEVEL: z
      .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
      .default('info'),
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
  },
  runtimeEnv: process.env,
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
