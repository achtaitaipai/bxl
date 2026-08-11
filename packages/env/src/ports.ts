import '#load-env';

/**
 * The ports the local stack runs on, and the single place they are read.
 *
 * Every localhost URL in this repository is derived from one of them rather
 * than repeated: moving the API is `SERVER_PORT` in the root `.env` and nothing
 * else. The same variables are read by `docker-compose.yml` — that is what
 * makes one file enough.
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
