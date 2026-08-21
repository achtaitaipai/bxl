import { defineConfig } from 'tsdown';

// The workspace packages ship TypeScript source, so the production build
// inlines them. Real dependencies (hono, @libsql/client, better-auth...) stay
// external and are resolved from node_modules at runtime, as usual.
export default defineConfig({
  // Three entries, one image: `index` serves, `migrate` applies the committed
  // SQL and exits, `moderator` grants the one role this app has. A release step
  // runs the second before any replica starts the first; the third is run by
  // hand, by somebody who has decided to trust somebody.
  entry: ['./src/index.ts', './src/migrate.ts', './src/moderator.ts'],
  format: 'esm',
  outDir: './dist',
  clean: true,
  noExternal: [/@repo\/.*/],
});
