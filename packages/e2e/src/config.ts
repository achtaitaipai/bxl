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

export const BASE_URL = `http://localhost:${WEB_PORT}`;
export const API_URL = `http://localhost:${SERVER_PORT}`;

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
  WEB_PORT: String(WEB_PORT),
  SERVER_PORT: String(SERVER_PORT),
  CORS_ORIGIN: BASE_URL,
  // Read by the server and baked into the browser bundle both: Vite prefers a
  // real environment variable over the .env file for PUBLIC_ keys.
  PUBLIC_SERVER_URL: API_URL,
};
