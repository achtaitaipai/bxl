// TEST_DATABASE_URL, and the root .env it comes from, without a schema and
// without `@repo/db` in tow — it has to be readable before DATABASE_URL is
// overwritten below. Its fallback is a file inside the checkout.
import {
  assertTestDatabaseUrl,
  TEST_DATABASE_URL,
} from '@repo/env/test-database';

// Re-exported so the suite has one place to read it from: `global-setup.ts`
// connects to it directly.
export { TEST_DATABASE_URL };

// Set once the values below are in place, and inherited by every worker Vitest
// forks. Without it the second call would compare TEST_DATABASE_URL to the
// DATABASE_URL the first one just wrote, and refuse to run on its own work.
const APPLIED = 'REPO_API_TEST_ENV_APPLIED';

/**
 * The environment every test process runs against.
 *
 * `@repo/db` opens its connection the moment it is imported, from whatever
 * `@repo/env/server` resolved — and that in turn loads the root .env through
 * dotenv, which never overwrites a variable that is already set. So whoever
 * writes `process.env` first wins, and this has to be it.
 *
 * `vitest.config.ts` calls `applyTestEnv()` at module scope, which is the
 * Vitest main process: a worker copies `process.env` when it is forked, so the
 * workers and `global-setup.ts` all inherit these values without a second
 * mechanism. `setup-env.ts` repeats the call inside the worker anyway.
 */
export function applyTestEnv(): void {
  if (process.env[APPLIED]) {
    return;
  }

  // The suite truncates every table between tests, so validate the target
  // before replacing DATABASE_URL with it — which is also why this runs here
  // rather than a line later: the check reads DATABASE_URL to compare against.
  assertTestDatabaseUrl(TEST_DATABASE_URL);

  process.env[APPLIED] = '1';
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  // Not only for the schema: `@repo/logger` wires pino-pretty as a transport —
  // a worker thread — whenever NODE_ENV is `development`. One per test file, all
  // of them to be torn down, for output nobody reads.
  process.env.NODE_ENV = 'test';
  // `fatal` is the quietest level the schema accepts; there is no `silent`.
  process.env.LOG_LEVEL ??= 'fatal';
  // Set and empty, so that a developer's own .env cannot send a test to a search
  // service that happens to be running. `sprite-search.test.ts` writes its own
  // answers.
  process.env.SEARCH_SERVICE_URL = '';
  // The same, for what would cost them money.
  process.env.ANTHROPIC_API_KEY = '';
  // Thirty-two characters because the schema says so. Nothing is signed with
  // it: no test here goes through the Better Auth runtime.
  //
  // `||=` rather than `??=`: `.env.example` ships the key present and empty, so
  // a `.env` copied from it — which is what CI does — puts an empty string in
  // `process.env`, which `??=` would keep and `emptyStringAsUndefined` would
  // then hand to the schema as undefined. Empty is unset here, as it is there.
  process.env.BETTER_AUTH_SECRET ||= 'test-only-never-signs-anything!!';
  // Required by the schema, and for the same reason as the secret above:
  // `@repo/db` pulls the whole server env in, and the env does not know that
  // this tier never mounts the auth handler. Nothing here signs in — the
  // fixtures write `user` rows straight through drizzle, see `helpers/db.ts` —
  // so these are two strings that exist and are never sent anywhere.
  process.env.GOOGLE_CLIENT_ID ||= 'test-only-never-used';
  process.env.GOOGLE_CLIENT_SECRET ||= 'test-only-never-used';
}
