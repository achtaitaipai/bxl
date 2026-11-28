import { listSitemapSprites } from '@repo/api';
import { env } from '@repo/env/server';
import { Hono } from 'hono';

/*
 * The two files a search engine asks for before it reads anything else.
 *
 * Here for the reason the link preview is: `apps/web` is a bundle of static
 * files, and neither of these can be one. The sitemap is a list of rows, and
 * `robots.txt` names the sitemap by an absolute address the bundle only learns
 * at build time. Left to the bundle, both addresses fall through to the SPA
 * fallback and answer `index.html` with a 200 — which a crawler reads as a
 * robots file with no rule in it and a sitemap that is not one.
 *
 * So `deploy/caddy/Caddyfile` sends both here, under the app's own name, the
 * way it sends an unfurler's request for `/s/<slug>`.
 */

export const crawl = new Hono();

/** Both routes below, for the limiter `index.ts` mounts over them. */
export const CRAWL_PATHS = ['/robots.txt', '/sitemap.xml'] as const;

/** The app's own address, without the slash a careless value may end in. */
const APP_URL = env.PUBLIC_WEB_URL.replace(/\/$/, '');

/** The name those addresses are written under — see `isAppAddress`. */
const APP_HOST = new URL(env.PUBLIC_WEB_URL).host;

/**
 * Whether the request came in under the app's name rather than this server's.
 *
 * A `robots.txt` speaks for the host it is fetched from, and this process is
 * reachable under two: the app's, through the proxy, and its own. Under its own
 * there is nothing to index — JSON, and the preview documents whose canonical
 * address is on the app — so that host is closed to crawlers outright, and the
 * sitemap is not offered there at all.
 *
 * The forwarded host is not trusted, and does not need to be: spoofing it gets
 * a caller the other of two public files.
 */
function isAppAddress(host: string | undefined): boolean {
  return host === APP_HOST;
}

/**
 * How long a crawler may keep either file, and how long the list is kept here.
 *
 * Ten minutes: a drawing published now is in the file by the time a crawler
 * that was told about it comes back, and one taken down leaves it as fast. The
 * second half matters more than it looks — the query reads every published row,
 * and these are public addresses that will run it for anybody who asks.
 */
const MAX_AGE_SECONDS = 600;

let cached: { xml: string; expiresAt: number } | undefined;

/**
 * `&` and `<` are the two that break a text node. A slug is `[a-z0-9-]` by
 * construction and the address is ours, so this guards a rule that lives in
 * another file rather than a value anyone has been seen to send.
 */
function escape(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

async function sitemap(): Promise<string> {
  const now = Date.now();
  if (cached && now < cached.expiresAt) return cached.xml;

  const sprites = await listSitemapSprites();

  // The home page first and without a date: it changes with every drawing
  // published, and a `lastmod` that is always « now » is one a crawler stops
  // believing for the rest of the file.
  const urls = [
    `  <url><loc>${escape(APP_URL)}/</loc></url>`,
    ...sprites.map(
      ({ slug, updatedAt }) =>
        `  <url><loc>${escape(`${APP_URL}/s/${encodeURIComponent(slug)}`)}</loc><lastmod>${updatedAt.toISOString()}</lastmod></url>`,
    ),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;

  cached = { xml, expiresAt: now + MAX_AGE_SECONDS * 1000 };
  return xml;
}

crawl.get('/robots.txt', (c) => {
  c.header('Cache-Control', `public, max-age=${MAX_AGE_SECONDS}`);

  if (!isAppAddress(c.req.header('host'))) {
    return c.text('User-agent: *\nDisallow: /\n');
  }

  // Nothing disallowed: what a stranger may not read answers a 404 on its own,
  // and a path listed here is a path advertised.
  return c.text(`User-agent: *\nAllow: /\n\nSitemap: ${APP_URL}/sitemap.xml\n`);
});

crawl.get('/sitemap.xml', async (c) => {
  if (!isAppAddress(c.req.header('host'))) return c.notFound();

  c.header('Cache-Control', `public, max-age=${MAX_AGE_SECONDS}`);
  c.header('Content-Type', 'application/xml; charset=utf-8');
  return c.body(await sitemap());
});
