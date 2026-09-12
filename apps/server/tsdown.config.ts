import { defineConfig } from 'tsdown';

// The workspace packages ship TypeScript source, so the production build
// inlines them. Real dependencies (hono, @libsql/client, better-auth...) stay
// external and are resolved from node_modules at runtime, as usual.
export default defineConfig({
  // Four entries, one image: `index` serves, `migrate` applies the committed
  // SQL and exits, `moderator` grants the one role this app has, `search-keys`
  // recomputes what the search matches. A release step runs the second before
  // any replica starts the first; the last two are run by hand.
  entry: [
    './src/index.ts',
    './src/migrate.ts',
    './src/moderator.ts',
    './src/search-keys.ts',
  ],
  format: 'esm',
  outDir: './dist',
  clean: true,
  noExternal: [/@repo\/.*/],
});
