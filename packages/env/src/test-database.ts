import '#load-env';
import { DEFAULT_DATABASE_URL, DEFAULT_TEST_DATABASE_URL } from '#ports';

/**
 * The throwaway database both test tiers run against.
 *
 * Its own export rather than a key in `#server`: `TEST_DATABASE_URL` is read
 * before `@repo/db` builds its pool — by `packages/api/tests/env.ts`, which
 * writes it into `DATABASE_URL` — and pulling the whole server schema in that
 * early would resolve the very variable it is about to overwrite.
 *
 * Unset is the normal case, in CI as much as on a fresh clone: the fallback is
 * built from `POSTGRES_TEST_PORT`, so it follows the port docker compose
 * publishes without a second value to keep in step.
 */
const configured = process.env.TEST_DATABASE_URL?.trim();

export const TEST_DATABASE_URL = configured || DEFAULT_TEST_DATABASE_URL;

// All three spell the same server, and a URL is free to use whichever.
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '::1'];

/**
 * Refuses destructive test setup unless the target is recognisably disposable
 * and distinct from the database the application itself would open.
 *
 * An unset `DATABASE_URL` falls back to `DEFAULT_DATABASE_URL` rather than
 * skipping the comparison. Unset is the normal case — on a fresh clone as in
 * CI — and `#server` derives that same value there, so it names the database
 * actually at risk. Skipping would leave only the marker check standing,
 * which covers the derived default by the coincidence of its name.
 */
export function assertTestDatabaseUrl(
  testDatabaseUrl: string,
  applicationDatabaseUrl: string | undefined = process.env.DATABASE_URL,
): void {
  const testDatabase = parsePostgresUrl(testDatabaseUrl, 'TEST_DATABASE_URL');

  if (!/(^|[_-])test($|[_-])/i.test(testDatabase.database)) {
    throw new Error(
      'TEST_DATABASE_URL must identify a test database. ' +
        'Its database name must contain a standalone "test" marker.',
    );
  }

  const applicationDatabase = parsePostgresUrl(
    applicationDatabaseUrl?.trim() || DEFAULT_DATABASE_URL,
    'DATABASE_URL',
  );

  if (
    testDatabase.host === applicationDatabase.host &&
    testDatabase.port === applicationDatabase.port &&
    testDatabase.database === applicationDatabase.database
  ) {
    throw new Error(
      'TEST_DATABASE_URL points at the same database as DATABASE_URL. ' +
        'Destructive test setup is refusing to run.',
    );
  }
}

/**
 * What `pg` would connect to, not what the URL reads like.
 *
 * `pg-connection-string` honours `host` and `port` from the query string —
 * that is how a unix socket or a tunnel is spelled — but takes the database
 * from the path and nothing else. A `?database=` is read by nobody, so reading
 * it here would approve a URL whose real target is the development database.
 */
function parsePostgresUrl(
  value: string,
  variable: string,
): { host: string; port: string; database: string } {
  const url = new URL(value);

  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new Error(`${variable} must be a PostgreSQL URL.`);
  }

  const configuredHost = url.searchParams.get('host') || url.hostname;
  const configuredPort = url.searchParams.get('port') || url.port || '5432';
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!configuredHost || !database || database.includes('/')) {
    throw new Error(`${variable} must identify a PostgreSQL database.`);
  }

  // Bracketed because `new URL` keeps an IPv6 host that way and `LOOPBACK_HOSTS`
  // is written the way a connection string carries it; the trailing dot of a
  // fully qualified name is the same name to the resolver.
  const hostname = configuredHost
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');

  return {
    host: LOOPBACK_HOSTS.includes(hostname) ? 'loopback' : hostname,
    port: configuredPort,
    database,
  };
}
