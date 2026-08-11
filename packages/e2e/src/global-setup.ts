import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stackEnv } from '#config';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

/**
 * Migrates and seeds the test database before the stack boots.
 *
 * Reuses the two scripts that already know how to do this rather than
 * reimplementing them — `drizzle-kit` reads its URL from `@repo/env/server`,
 * and `@repo/seed` skips its work when a joke already exists, so a second run
 * against a container that is still up costs a couple of queries.
 *
 * It runs before `webServer`, which is what lets the specs assume a populated
 * feed on the very first page they open.
 */
export default function globalSetup(): void {
  const env = { ...process.env, ...stackEnv };

  const run = (filter: string, script: string) => {
    execFileSync('pnpm', ['--filter', filter, script], {
      cwd: repoRoot,
      env,
      stdio: 'inherit',
    });
  };

  run('@repo/db', 'db:migrate');
  run('@repo/seed', 'db:seed');
}
