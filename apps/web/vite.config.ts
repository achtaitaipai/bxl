import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { devtools } from '@tanstack/devtools-vite';

import { tanstackRouter } from '@tanstack/router-plugin/vite';

import viteReact from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { env } from '@repo/env/server';
import { DEFAULT_LOCALE, t } from '@repo/i18n';

/**
 * `index.html` is served before any script runs, so the tab title and the
 * document language cannot come from a component. They are injected here
 * instead, which keeps them in `@repo/i18n` with the rest of the wording.
 *
 * The title is only there for the boot: the router takes the head over as soon
 * as it renders, and `main.tsx` drops this one on the way (`data-boot-title`).
 */
function htmlWording(): Plugin {
  return {
    name: 'html-wording',
    transformIndexHtml: (html) => ({
      html: html.replace('<html>', `<html lang="${DEFAULT_LOCALE}">`),
      tags: [
        {
          tag: 'title',
          attrs: { 'data-boot-title': '' },
          children: t('app.name'),
          injectTo: 'head-prepend',
        },
      ],
    }),
  };
}

const config = defineConfig({
  // A single `.env` lives at the monorepo root.
  envDir: resolve(import.meta.dirname, '../..'),
  envPrefix: 'PUBLIC_',
  server: { port: env.WEB_PORT },
  preview: { port: env.WEB_PORT },
  // The browser reads PUBLIC_SERVER_URL from the bundle, and Vite would only
  // put it there if the root .env spells it out. Injecting the value
  // `@repo/env/server` resolved is what lets SERVER_PORT alone move the API:
  // the default it derives reaches the client the same way an explicit
  // variable would. Skipped when there is nothing to inject — a production
  // build waved through with SKIP_ENV_VALIDATION — so `@repo/env/web` still
  // throws in the browser rather than receiving `undefined`.
  define: env.PUBLIC_SERVER_URL
    ? {
        'import.meta.env.PUBLIC_SERVER_URL': JSON.stringify(
          env.PUBLIC_SERVER_URL,
        ),
      }
    : {},
  // Without this, esbuild would pre-bundle @repo/env and bypass Vite's
  // `import.meta.env` substitution.
  optimizeDeps: { exclude: ['@repo/env'] },
  resolve: { tsconfigPaths: true },
  plugins: [
    devtools(),
    htmlWording(),
    tailwindcss(),
    // Kept in step with `tsr.config.json`, which the `tsr generate` CLI reads.
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
      routesDirectory: './src/app/routes',
      generatedRouteTree: './src/app/routeTree.gen.ts',
    }),
    viteReact(),
  ],
});

export default config;
