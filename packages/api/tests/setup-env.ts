import { applyTestEnv } from '#tests/env';

// The call `vitest.config.ts` already made, repeated inside the worker. Both of
// Vitest's pools hand `process.env` down, so this is redundant today — and free
// insurance for the day one of them stops.
applyTestEnv();
