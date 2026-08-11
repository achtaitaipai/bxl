import '#load-env';

/**
 * The ports the local stack runs on, and the single place they are read.
 *
 * Every localhost URL in this repository is derived from one of them rather
 * than repeated: moving the API is `SERVER_PORT` in the root `.env` and nothing
 * else, and a `DATABASE_URL` that has drifted away from the port docker compose
 * publishes stops being a thing that can happen. The same variables are read by
 * `docker-compose.yml` — that is what makes one file enough.
 *
 * Read raw, before any schema: the defaults in `#server` are built out of these
 * values, so they have to exist before the schema that validates them does.
 * Only in production, where every URL is required and nothing is derived, does
 * this file stop mattering.
 */
const readPort = (name: string, fallback: number): number => {
  const value = Number(process.env[name]);
  // A port that is not a port falls back rather than throwing: the variable
  // itself is validated in `#server`, and that error names it.
  return Number.isInteger(value) && value > 0 && value < 65536
    ? value
    : fallback;
};

export const SERVER_PORT = readPort('SERVER_PORT', 3001);
export const WEB_PORT = readPort('WEB_PORT', 3000);

// The two databases docker compose publishes. Neither port is read by the
// server itself — they exist here so the connection strings below can be built
// from them, which is why they are absent from the `#server` schema.
export const POSTGRES_PORT = readPort('POSTGRES_PORT', 5432);
export const POSTGRES_TEST_PORT = readPort('POSTGRES_TEST_PORT', 5433);

// Credentials and database names match the root docker-compose.yml.
export const DEFAULT_DATABASE_URL = `postgresql://postgres:postgres@localhost:${POSTGRES_PORT}/template`;
export const DEFAULT_TEST_DATABASE_URL = `postgresql://postgres:postgres@localhost:${POSTGRES_TEST_PORT}/template_test`;
