import { defineConfig } from 'vitest/config';
// Extension included: Vite's native config loader cannot resolve it otherwise.
import { applyTestEnv } from './tests/env.ts';

// Module scope, and before `defineConfig` on purpose: this runs in the Vitest
// main process, which is where `globalSetup` runs and what the workers copy
// their environment from. See tests/env.ts for why the ordering matters.
applyTestEnv();

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // `setup-env.ts` first: nothing after it may reach `@repo/env/server`
    // before it has run. `setup.ts` then owns the per-file database lifecycle.
    setupFiles: ['./tests/setup-env.ts', './tests/setup.ts'],
    globalSetup: ['./tests/global-setup.ts'],
    // One database file, emptied between tests: two files in flight would wipe
    // each other's rows mid-assertion. A database per worker would lift that,
    // at the price of a `DATABASE_URL` chosen per process — which means
    // `@repo/db` would have to stop being a process-wide singleton.
    fileParallelism: false,
    // No `globals: true`: `describe`/`it`/`expect` are imported like anything
    // else, so `types: ["node"]` in tsconfig.json stays honest.
    globals: false,
    testTimeout: 15_000,
    // Wide enough for `globalSetup` to build the database from the migrations.
    hookTimeout: 60_000,
  },
});
