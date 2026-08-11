import { closeDb } from '@repo/db';
import { afterAll, beforeEach } from 'vitest';
import { resetDb } from '#tests/helpers/db';

// Every test starts from an empty database rather than from whatever the one
// before it left behind. Cheaper than it looks — one DELETE per table over
// seven of them — and it is what lets a test assert on `items.length` at all.
beforeEach(async () => {
  await resetDb();
});

// Each test file is its own module graph, so each one opens its own connection
// through the `@repo/db` singleton. Closing it is what lets the worker exit.
afterAll(async () => {
  await closeDb();
});
