import { env } from '@repo/env/server';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  // A directory: drizzle-kit scans it recursively, so new table files need no
  // registration anywhere.
  schema: './src/schema',
  out: './drizzle',
  dbCredentials: {
    url: env.DATABASE_URL,
  },
});
