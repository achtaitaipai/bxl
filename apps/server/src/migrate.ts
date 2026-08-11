import { closeDb, runMigrations } from '@repo/db';
import { logger } from '@repo/logger';

/**
 * The release-phase entry point: applies pending migrations and exits.
 *
 * A second entry rather than a flag on the server so that a deployment can
 * migrate once, from one place, before any replica starts — which is what
 * `RUN_MIGRATIONS_ON_BOOT` cannot give you, drizzle taking no advisory lock.
 * Same image, same bundle, same `DRIZZLE_MIGRATIONS_DIR`.
 */
try {
  await runMigrations();
} catch (error) {
  logger.fatal({ err: error }, 'migration failed');
  process.exitCode = 1;
} finally {
  // The app's own connection is opened by importing @repo/db, and holds the
  // event loop open even though nothing here used it.
  await closeDb();
}
