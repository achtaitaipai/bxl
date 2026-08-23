import { readdirSync } from 'node:fs';

import { config } from '@repo/eslint-config/react-internal';

/**
 * The dependency rules from the README, mechanised. They match on import
 * specifiers, which is only reliable because every internal import goes
 * through `#/` — the relative-import ban below is what keeps that true.
 */

// A value import would pull the routers, @repo/db and the pg driver into the
// browser bundle. Everything the browser needs as a value is in @repo/contract.
const apiIsTypeOnly = {
  name: '@repo/api',
  allowTypeImports: true,
  message:
    'Import type only — the browser gets its values from @repo/contract.',
};

// Only vite.config.ts, which runs in Node, may read the server env.
const serverEnvStaysOut = {
  name: '@repo/env/server',
  message: 'The browser reads @repo/env/web.',
};

const aliasOnly = {
  regex: '^\\.',
  message: 'Use the #/ alias, even between siblings.',
};

// A narrower flat-config block replaces the whole rule options rather than
// merging them, so each tier restates the base restrictions and adds its own.
const restrictImports = (...patterns) => ({
  'no-restricted-imports': 'off',
  '@typescript-eslint/no-restricted-imports': [
    'error',
    {
      paths: [apiIsTypeOnly, serverEnvStaysOut],
      patterns: [aliasOnly, ...patterns],
    },
  ],
});

// Read from the tree, so a new feature is covered without editing this file.
const features = readdirSync(new URL('./src/features', import.meta.url), {
  withFileTypes: true,
})
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

/** @type {import("eslint").Linter.Config} */
export default [
  ...config,
  // `routeTree.gen.ts` is written by TanStack Router, not by us.
  { ignores: ['dist/**', '**/routeTree.gen.ts'] },

  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      ...restrictImports(),
      // `throw redirect(...)` / `throw notFound(...)` is how TanStack Router
      // interrupts a guard or a loader — the thrown value is a signal it
      // catches itself, not an error anyone reports.
      '@typescript-eslint/only-throw-error': [
        'error',
        {
          allow: [
            {
              from: 'package',
              package: '@tanstack/router-core',
              name: ['Redirect', 'NotFoundError'],
            },
          ],
        },
      ],
    },
  },

  // The shared tier sits below everything: it must not know about the shell
  // or any feature. `components/` is in it — a component two features share is
  // lifted here rather than copied, and lifting it is only safe while it cannot
  // reach back up.
  {
    files: ['src/{components,hooks,lib,utils}/**/*.{ts,tsx}'],
    rules: restrictImports({
      regex: '^#/(app|features)/',
      message: 'The shared tier must not import the shell or a feature.',
    }),
  },

  // Features may reach the shared tier and @repo/*, nothing above them.
  ...features.map((feature) => ({
    files: [`src/features/${feature}/**/*.{ts,tsx}`],
    rules: restrictImports(
      {
        regex: '^#/app/',
        message: 'A feature must not reach back into the shell.',
      },
      {
        regex: `^#/features/(?!${feature}(/|$))`,
        message:
          'One feature never imports another — lift what they share into the shared tier or @repo/*.',
      },
    ),
  })),
];
