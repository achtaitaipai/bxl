import { resolve } from 'node:path';
import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite';
import { devtools } from '@tanstack/devtools-vite';

import { tanstackRouter } from '@tanstack/router-plugin/vite';

import viteReact from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { env } from '@repo/env/server';
import { DEFAULT_LOCALE, t } from '@repo/i18n';

import {
  PREVIEW_IMAGE_HEIGHT,
  PREVIEW_IMAGE_PATH,
  PREVIEW_IMAGE_WIDTH,
} from '#/utils/preview-image';

/**
 * Everything in the head that is settled before a script runs.
 *
 * `index.html` is served before any script runs, so the tab title and the
 * document language cannot come from a component. They are injected here
 * instead, which keeps them in `@repo/i18n` with the rest of the wording — and
 * the link preview with them, which is the other half of this plugin.
 *
 * The title is only there for the boot: the router takes the head over as soon
 * as it renders, and `main.tsx` drops this one on the way (`data-boot-title`).
 * The preview tags are the opposite — nothing in the app ever rewrites them,
 * because what reads them runs no JavaScript at all. That asymmetry is the
 * whole design: what a machine reads is in the bytes, what a reader sees is in
 * React.
 */
function documentHead(): Plugin {
  const meta = (attrs: Record<string, string>): HtmlTagDescriptor => ({
    tag: 'meta',
    attrs,
    injectTo: 'head',
  });

  // Absent only under SKIP_ENV_VALIDATION, and left absent the same way
  // `define` below leaves the API address: an absolute URL cannot be invented,
  // and a card pointing at `undefined/og.png` is worse than a card with no
  // picture. CI builds like that deliberately; the image never does.
  const site = env.PUBLIC_WEB_URL?.replace(/\/$/, '');
  const image = site ? `${site}${PREVIEW_IMAGE_PATH}` : undefined;

  return {
    name: 'document-head',
    transformIndexHtml: (html) => ({
      html: html.replace('<html>', `<html lang="${DEFAULT_LOCALE}">`),
      tags: [
        {
          tag: 'title',
          attrs: { 'data-boot-title': '' },
          // Composed through the same key the routes use, so the separator
          // stays the locale's business. This is the title every crawler that
          // never reaches the router reads, so it says what the site is rather
          // than only what it is called.
          children: t('app.documentTitle', {
            page: t('app.tagline'),
            app: t('app.name'),
          }),
          injectTo: 'head-prepend',
        },
        meta({ name: 'description', content: t('app.description') }),
        // `property` rather than `name`, because Open Graph is RDFa and a
        // crawler looking for `property="og:title"` finds nothing on a `name`.
        // Twitter's own tags are the other way round, and are spelled with
        // `name` below.
        meta({ property: 'og:type', content: 'website' }),
        meta({ property: 'og:site_name', content: t('app.name') }),
        meta({ property: 'og:title', content: t('app.name') }),
        meta({ property: 'og:description', content: t('app.description') }),
        ...(site && image
          ? [
              // The site's own address rather than the page's, and it has to
              // be: there is one document here, and a crawler on /s/<slug> is
              // reading these very bytes. What answers that address with a
              // sprite's own card is the server — see `apps/server/src/preview`.
              meta({ property: 'og:url', content: `${site}/` }),
              meta({ property: 'og:image', content: image }),
              meta({
                property: 'og:image:width',
                content: String(PREVIEW_IMAGE_WIDTH),
              }),
              meta({
                property: 'og:image:height',
                content: String(PREVIEW_IMAGE_HEIGHT),
              }),
              meta({ property: 'og:image:alt', content: t('app.previewAlt') }),
              // Twitter falls back to og:* for the title, the description and
              // the picture alike, so the card's *shape* is the only thing it
              // has to be told.
              meta({ name: 'twitter:card', content: 'summary_large_image' }),
              meta({ name: 'twitter:image', content: image }),
            ]
          : []),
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
  define: {
    ...(env.PUBLIC_SERVER_URL
      ? {
          'import.meta.env.PUBLIC_SERVER_URL': JSON.stringify(
            env.PUBLIC_SERVER_URL,
          ),
        }
      : {}),
    // The same hop, for the same reason: the canonical link in `__root.tsx` is
    // built in the browser, and a derived default never reaches it otherwise.
    ...(env.PUBLIC_WEB_URL
      ? {
          'import.meta.env.PUBLIC_WEB_URL': JSON.stringify(env.PUBLIC_WEB_URL),
        }
      : {}),
  },
  // Without this, esbuild would pre-bundle @repo/env and bypass Vite's
  // `import.meta.env` substitution.
  optimizeDeps: { exclude: ['@repo/env'] },
  resolve: { tsconfigPaths: true },
  plugins: [
    devtools(),
    documentHead(),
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
