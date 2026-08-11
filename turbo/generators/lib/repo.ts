import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PlopTypes } from '@turbo/gen';

/**
 * `turbo gen` injects the repository paths into the answers, so a generator
 * never has to guess where it was invoked from.
 */
export function repoRoot(answers: PlopTypes.Answers): string {
  // `Answers` is a `Record<string, any>`, so the shape has to be stated here
  // rather than trusted — hence the check below rather than a bare cast.
  const turbo = answers.turbo as { paths?: { root?: string } } | undefined;
  const root: unknown = turbo?.paths?.root;

  if (typeof root !== 'string') {
    throw new Error(
      'turbo.paths.root is missing — these generators only run through `turbo gen`.',
    );
  }

  return root;
}

export function readFile(root: string, file: string): string {
  return readFileSync(join(root, file), 'utf8');
}

export function writeFile(root: string, file: string, content: string): void {
  writeFileSync(join(root, file), content);
}

/**
 * Prettier has the last word on formatting. That is what lets the templates and
 * the insertion helpers emit merely *valid* TypeScript rather than perfectly
 * laid-out TypeScript — quote style, line wrapping and trailing commas are all
 * settled here, from the repo's own `.prettierrc.json`.
 */
export function formatFiles(root: string, files: string[]): void {
  if (files.length === 0) return;

  execFileSync(
    'pnpm',
    ['exec', 'prettier', '--write', '--log-level', 'warn', ...files],
    { cwd: root, stdio: 'inherit' },
  );
}
