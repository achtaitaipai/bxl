import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env } from '@repo/env/server';
import { logger } from '@repo/logger';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { connect } from '#connect';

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
 * `migrate()` records what it applied in `__drizzle_migrations`, so this is
 * idempotent: against an up-to-date database it costs one query. That is what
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

  // A connection of its own rather than the app's, so this can run from a
  // release step that never builds the app's client — and so it is closed
  // before the server starts serving.
  const client = await connect(env.DATABASE_URL);

  try {
    logger.info({ migrationsFolder }, 'applying migrations');
    await migrate(drizzle({ client }), { migrationsFolder });
    logger.info('database is up to date');
  } finally {
    client.close();
  }
}
