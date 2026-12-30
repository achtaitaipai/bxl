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
    // The web app's own address, which is not the same question CORS_ORIGIN
    // asks even where the two hold the same string: one names who may call this
    // API, the other names where the app's pages live. They part company in the
    // web image, which passes a throwaway CORS_ORIGIN purely to satisfy this
    // schema — see apps/web/Dockerfile.
    //
    // `vite.config.ts` reads it to write the absolute `og:url` and `og:image`
    // into index.html: a link preview is rendered by a crawler that has no
    // origin of its own to resolve a relative path against.
    PUBLIC_WEB_URL: localOnly(z.url(), `http://localhost:${WEB_PORT}`),
    // Read server-side too: the public URL the server is reachable at.
    PUBLIC_SERVER_URL: localOnly(z.url(), `http://localhost:${SERVER_PORT}`),
    // A path inside the checkout, so a fresh clone has a database as soon as it
    // has run the migrations — and each worktree has its own. See `#database-url`.
    DATABASE_URL: localOnly(sqliteUrl, DEFAULT_DATABASE_URL),
    // Deliberately has no default: a fallback secret would silently ship to
    // production. Generate one with `openssl rand -base64 32`.
    BETTER_AUTH_SECRET: z.string().min(32),
    // The only way into an account, so no defaults here either: a server that
    // boots without them is one where nobody can sign in, and finding that out
    // from a redirect loop is worse than finding it out from this line.
    //
    // The authorised redirect URI registered with Google is
    // `${PUBLIC_SERVER_URL}/api/auth/callback/google`, one per environment —
    // which is why PUBLIC_SERVER_URL has to be the address a browser can
    // actually reach in production, not an origin internal to the cluster.
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    // The OpenID issuer `pnpm test:e2e` stands up in place of Google, and the
    // switch that mounts a second provider next to it. Unset everywhere else,
    // which is the point: there is no flag to get wrong, only an address that
    // is either there or is not.
    //
    // Google's own endpoints cannot be pointed at a local server — better-auth
    // lets a provider override `authorizationEndpoint` but keeps
    // `https://oauth2.googleapis.com/token` — so a suite that drives the real
    // button has to drive a real OAuth provider. This is that provider. See
    // `packages/e2e/src/oidc-server.ts`.
    //
    // Refused outright below anywhere but a test run, rather than merely
    // ignored: a second door into every account is not something to leave to a
    // reader of this file noticing which branch they are in.
    E2E_OAUTH_ISSUER_URL: z.url().optional(),
    // How many reverse proxies sit in front of the server. Both rate limiters —
    // this app's over /trpc/*, Better Auth's over /api/auth/* — are keyed per
    // caller, and the caller's address is only recoverable from
    // `X-Forwarded-For` by counting entries in from the right: the leftmost is
    // whatever the client felt like sending. 0 ignores the header and uses the
    // socket, which is right with nothing in front and puts every caller in one
    // bucket behind a proxy. See apps/server/README.md.
    TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
    // The ceiling of this app's own limiter over /trpc/*, per caller per
    // minute. The default is what a person browsing hard cannot reach and a
    // script can — see `apps/server/src/trpc-limits.ts` for the shape.
    //
    // Named here rather than left a constant because one caller legitimately
    // looks like a script: `pnpm test:e2e` drives the whole app from a single
    // process and a single address, so the entire suite shares one bucket. It
    // was already spending the whole allowance, which made the next spec anyone
    // wrote fail somewhere else — and a limit that turns « we added a test »
    // into « an unrelated page 429s » is a limit teaching the wrong lesson.
    // `packages/e2e/src/config.ts` raises it for that stack and nothing else.
    TRPC_MAX_REQUESTS_PER_MINUTE: z.coerce.number().int().min(1).default(300),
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
    // Where `apps/search` answers, inside the machine. Optional, and really so:
    // without it the search compares titles and nothing else, which is also what
    // it falls back to whenever that service is down.
    SEARCH_SERVICE_URL: z.url().optional(),
    // What finds other words for a title, so that « Megot » answers
    // « cigarette ». Optional too, and it costs money: without it no title is
    // tagged, and the search goes on with the tags it already has.
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    // Pino's levels, in order. `debug` adds the request line for /health,
    // which is why it is not the default.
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

// The one rule that is about two variables at once, so it lives beside neither.
// A test issuer outside a test run is a second door into every account, opened
// by an identity nobody verified — refused at boot rather than guarded for at
// the call site, because a guard is something a later edit walks around and a
// process that will not start is not.
//
// Stated as what is allowed rather than what is forbidden, and read from
// `process.env` rather than from `env`: `NODE_ENV` has a default of
// `development` here and is whatever the process was handed under
// `SKIP_ENV_VALIDATION`, so a rule that only fires on `production` leaves the
// door open on every deployment that never set the variable — which is every
// deployment that runs `node dist/index.mjs` outside the image. `packages/e2e`
// sets `NODE_ENV=test` on the server it starts, and nothing else should.
if (process.env.NODE_ENV !== 'test' && env.E2E_OAUTH_ISSUER_URL) {
  throw new Error(
    'E2E_OAUTH_ISSUER_URL is set outside a test run. It mounts a second ' +
      'sign-in provider whose identities nobody verifies, and is only ' +
      'allowed with NODE_ENV=test — refusing to start.',
  );
}
