import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env } from '@repo/env/server';
import { logger } from '@repo/logger';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

/**
 * Where the committed SQL lives.
 *
 * Resolved from this module's own URL, which is right everywhere `@repo/*` is
 * consumed as source — dev, tsx, vitest. It is wrong in `apps/server`'s
 * production bundle: tsdown inlines every workspace package, so at runtime this
 * file *is* `dist/index.mjs` and a relative path would point beside it instead.
 * The image copies `drizzle/` in and names it through `DRIZZLE_MIGRATIONS_DIR`,
 * which wins here — an explicit path beats one that happens to resolve.
 */
export const MIGRATIONS_FOLDER =
  env.DRIZZLE_MIGRATIONS_DIR ??
  fileURLToPath(new URL('../drizzle', import.meta.url));

/**
 * Brings the database up to the committed migrations.
 *
 * `migrate()` records what it applied in `drizzle.__drizzle_migrations`, so this
 * is idempotent: against an up-to-date database it costs one query. That is what
 * makes it safe to run on every boot.
 */
export async function runMigrations(
  migrationsFolder = MIGRATIONS_FOLDER,
): Promise<void> {
  if (!existsSync(`${migrationsFolder}/meta/_journal.json`)) {
    throw new Error(
      `No drizzle journal under ${migrationsFolder}. ` +
        'Set DRIZZLE_MIGRATIONS_DIR to the folder holding the committed SQL.',
    );
  }

  // A pool of its own rather than the app's, for one reason: `statement_timeout`
  // is 15s on that one, and a migration is the one place a long statement is
  // legitimate — adding an index to a large table is not a slow page. One
  // connection, no timeout, closed before the server starts serving.
  const pool = new Pool({ connectionString: env.DATABASE_URL, max: 1 });
  // A pool with no listener rethrows `error` as an uncaught exception, which
  // would report a database that is merely still booting as a crash.
  pool.on('error', () => {});

  try {
    await waitForPostgres(pool);
    logger.info({ migrationsFolder }, 'applying migrations');
    await migrate(drizzle({ client: pool }), { migrationsFolder });
    logger.info('database is up to date');
  } finally {
    await pool.end();
  }
}

/**
 * A container orchestrator starts this process the moment Postgres' port is
 * published, which is well before Postgres answers on it.
 */
async function waitForPostgres(pool: Pool, attempts = 40): Promise<void> {
  const { host, pathname } = new URL(env.DATABASE_URL);

  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query('select 1');
      return;
    } catch (cause) {
      if (attempt >= attempts) {
        throw new Error(
          `No Postgres at ${host}${pathname} after ${attempts} tries.`,
          { cause },
        );
      }

      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}
