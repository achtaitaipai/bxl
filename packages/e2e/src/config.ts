// Loads the root .env on the way — nothing else in a Playwright process would.
// The same export `packages/api`'s suite runs against, so the two tiers cannot
// drift onto different databases; its fallback is a file inside the checkout.
import {
  assertTestDatabaseUrl,
  TEST_DATABASE_URL,
} from '@repo/env/test-database';

// Before `stackEnv` below points the whole stack at it: these specs run against
// a database the suite is free to wipe, and this is what says so.
assertTestDatabaseUrl(TEST_DATABASE_URL);

/**
 * The stack these tests drive, and the database behind it.
 *
 * Its own ports and its own database on purpose: `pnpm test:e2e` then works
 * from cold, never writes to the developer's data, and does not fight a
 * `pnpm dev` that is already holding 3000 and 3001.
 *
 * Deliberately far apart, and not adjacent: Vite does not run with
 * `strictPort`, so a busy port makes it quietly serve on the next one — and
 * neighbouring numbers would let the web app land on the API's.
 */
export const WEB_PORT = 4300;
export const SERVER_PORT = 4400;
// The suite's own OpenID provider — see `oidc-server.ts` for why there is one.
// Far from the other two for the same reason they are far from each other.
export const OIDC_PORT = 4500;

export const BASE_URL = `http://localhost:${WEB_PORT}`;
export const API_URL = `http://localhost:${SERVER_PORT}`;
export const OIDC_URL = `http://localhost:${OIDC_PORT}`;

export { TEST_DATABASE_URL };

/**
 * What the two dev servers are started with.
 *
 * `@repo/env` loads the root .env through dotenv, which never overwrites a
 * variable that is already set — so everything here wins over the developer's
 * own file without a second config to keep in sync.
 */
export const stackEnv = {
  DATABASE_URL: TEST_DATABASE_URL,
  // The other half of `E2E_OAUTH_ISSUER_URL` below: `@repo/env/server` refuses
  // to boot with the issuer set unless the process says it is a test run. That
  // way round rather than refusing on `production` alone, because `NODE_ENV`
  // unset is the ordinary way of getting `development` — so the rule has to be
  // what is allowed, not what is forbidden. Given to all three processes and
  // not only to the API: `apps/web/vite.config.ts` reads `@repo/env/server` too.
  NODE_ENV: 'test',
  WEB_PORT: String(WEB_PORT),
  SERVER_PORT: String(SERVER_PORT),
  CORS_ORIGIN: BASE_URL,
  // The same string as CORS_ORIGIN and not the same fact — see the schema. Said
  // rather than left to the default it would land on anyway: the default is
  // derived from the WEB_PORT two lines up, so it happens to be right here, and
  // `vite.config.ts` now writes this value into index.html as an absolute
  // og:url. A suite whose pages name an address it never chose is a suite that
  // cannot assert on one.
  PUBLIC_WEB_URL: BASE_URL,
  // Read by the server and baked into the browser bundle both: Vite prefers a
  // real environment variable over the .env file for PUBLIC_ keys.
  PUBLIC_SERVER_URL: API_URL,
  // Google cannot be stood up on localhost — Better Auth hardcodes its token
  // endpoint — so the suite signs in through a provider of its own. These two
  // are the whole switch: the address mounts the provider server-side, the id
  // is what the sign-in button names instead of `google`.
  //
  // The id is repeated in `packages/auth/src/auth.ts`, which is where it is
  // mounted. A shared constant would mean depending on `@repo/auth` from a
  // Playwright process, and this tier drives the app over HTTP precisely so it
  // does not. Both ends say so in a comment.
  E2E_OAUTH_ISSUER_URL: OIDC_URL,
  PUBLIC_E2E_OAUTH_PROVIDER: 'e2e',
  // Credentials the app validates by presence alone; the provider above takes
  // whatever it is handed. Named rather than left out, because `@repo/env`
  // requires them and a suite that inherited a developer's real ones would be
  // sending its sign-ins to Google.
  GOOGLE_CLIENT_ID: 'e2e',
  GOOGLE_CLIENT_SECRET: 'e2e',
  // Emptied rather than left out, so that a developer's own .env cannot lend the
  // suite a search service CI does not have.
  SEARCH_SERVICE_URL: '',
  ANTHROPIC_API_KEY: '',
  // The whole suite is one process driving the app from one address, so all of
  // it shares a single bucket of the limiter in
  // `apps/server/src/trpc-limits.ts` — which is shaped to slow down exactly
  // that. At its default of 300 a minute the suite was already spending the
  // allowance, so adding a spec made some *other* spec fail with a 429, which
  // is a failure that teaches nothing about the app. Raised here and nowhere
  // else: production keeps the number a person cannot reach.
  TRPC_MAX_REQUESTS_PER_MINUTE: '2000',
};
