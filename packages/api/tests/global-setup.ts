import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { TEST_DATABASE_URL } from '#tests/env';

// packages/api/tests/ -> packages/db/drizzle
const migrationsFolder = fileURLToPath(
  new URL('../../db/drizzle', import.meta.url),
);

/**
 * Brings the test database up to the committed migrations, once per run.
 *
 * Deliberately not through `@repo/db`: importing it would build the app's
 * singleton pool here in the Vitest main process — a connection nobody closes,
 * pointed at whatever `@repo/env/server` resolved rather than at the constant
 * the workers agree on. A raw pool and drizzle's own migrator is the whole
 * dependency, and `migrate()` records what it applied in
 * `drizzle.__drizzle_migrations`, so a second run against a container that is
 * still up costs one query.
 */
export async function setup(): Promise<void> {
  if (!existsSync(`${migrationsFolder}/meta/_journal.json`)) {
    throw new Error(
      `No drizzle journal under ${migrationsFolder} — has packages/db moved?`,
    );
  }

  const pool = new Pool({ connectionString: TEST_DATABASE_URL, max: 1 });
  // A pool with no listener rethrows `error` as an uncaught exception, which
  // would report a database that is merely still booting as a crash.
  pool.on('error', () => {});

  try {
    await waitForPostgres(pool);
    await migrate(drizzle({ client: pool }), { migrationsFolder });
  } finally {
    await pool.end();
  }
}

/** `docker compose up -d` returns well before Postgres accepts connections. */
async function waitForPostgres(pool: Pool, attempts = 40): Promise<void> {
  const { host, pathname } = new URL(TEST_DATABASE_URL);

  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query('select 1');
      return;
    } catch (cause) {
      if (attempt >= attempts) {
        throw new Error(
          `No Postgres at ${host}${pathname} after ${attempts} tries. ` +
            'Run `pnpm db:test:up`.',
          { cause },
        );
      }

      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}
