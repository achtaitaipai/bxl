import { defineConfig } from 'tsdown';

export default defineConfig({
  // Two entries because there are two processes: `index` answers, and forks
  // `image-worker` for as long as there are drawings to read. See
  // `src/image-encoder.ts`.
  entry: ['./src/index.ts', './src/image-worker.ts'],
  format: 'esm',
  outDir: './dist',
  clean: true,
  noExternal: [/@repo\/.*/],
});
