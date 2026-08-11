import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { config } from 'dotenv';

// Loads the shared `.env` from the monorepo root, wherever the process is run from.
function findWorkspaceRoot(start = process.cwd()): string | undefined {
  let dir = start;
  for (;;) {
    if (existsSync(resolve(dir, 'pnpm-workspace.yaml'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

const root = findWorkspaceRoot();
if (root) config({ path: resolve(root, '.env'), quiet: true });

/**
 * The checkout this process belongs to.
 *
 * Exported because the default database paths in `#database-url` are built from
 * it: an absolute path is what makes them right whatever the `cwd` — every app
 * runs its own dev command from its own directory — and what gives each `git
 * worktree` a database of its own without anyone configuring one.
 *
 * Falls back to the working directory, which is only ever wrong outside a
 * checkout; there is nothing better to guess there.
 */
export const workspaceRoot = root ?? process.cwd();
