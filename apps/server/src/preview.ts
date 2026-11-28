import {
  PREVIEW_HEIGHT,
  PREVIEW_WIDTH,
  getSpritePreview,
  renderSpritePreview,
  type SpritePreview,
} from '@repo/api';
import { env } from '@repo/env/server';
import {
  createTranslator,
  resolveLocale,
  type Locale,
  type TranslateFn,
} from '@repo/i18n';
import { TRPCError } from '@trpc/server';
import { createHash } from 'node:crypto';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { getClientBucket } from '#/client-ip';

/*
 * The link preview of one sprite, for the crawlers that unfurl a shared
 * address.
 *
 * This is the one thing on this server that answers in markup, and it exists
 * because nothing else can. `apps/web` is a bundle of static files: every
 * address under `/s/` is answered by the same prebuilt `index.html`, and the
 * tags the router writes for a sprite land in the DOM only once JavaScript has
 * run — which on Slack, Discord, Twitter, Facebook and iMessage it never does.
 * So a machine asking for a sprite's address is sent here instead, by a matcher
 * in `deploy/caddy/Caddyfile`, and a person is not.
 *
 * Search engines are sent here by the same matcher, and for the same reason:
 * the page they would otherwise index is an empty `<div>`. That is why the body
 * says in words what the head says in tags — an unfurler reads only the head,
 * and a search engine weighs a page by what is on it.
 *
 * The document below is for those machines and no one else. It carries no script,
 * no stylesheet and no image of its own, which is what lets the server's
 * `default-src 'none'` stay exactly as strict as it was — a person who reaches
 * it under this server's own name is moved on by a `<meta http-equiv="refresh">`
 * and, failing that, by the one link in the body.
 */

export const preview = new Hono();

/**
 * Lets the picture be loaded from a page that is not this site.
 *
 * `secureHeaders` sets `Cross-Origin-Resource-Policy: same-origin` over
 * everything, deliberately, so that no page can `<img src>` a JSON endpoint.
 * A public picture is the one response that policy is not protecting: a card is
 * rendered inside Slack, Discord or a reader's own page, and some of them
 * hotlink it rather than proxying it through their own domain.
 *
 * Its own middleware, and mounted *above* `secureHeaders` in `index.ts`, which
 * is the only ordering that works: a middleware's work after `await next()`
 * runs outermost-last, so setting this header inside the route would be undone
 * on the way back out. Written here rather than there so the exception sits
 * beside the route it is an exception for.
 */
export const previewImageHeaders = createMiddleware(async (c, next) => {
  await next();
  c.res.headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
});

/** The one path that middleware covers, so `index.ts` cannot mount it wider. */
export const PREVIEW_IMAGE_PATH = '/s/*/og.png';

/** Both routes below, for the limiter `index.ts` mounts over them. */
export const PREVIEW_PATH = '/s/*';

/**
 * How long an unfurler may keep the picture.
 *
 * An hour rather than a year: a published sprite can still be edited, and the
 * ETag below is what makes a revalidation cheap when it has not been. Long
 * enough that a link doing the rounds is drawn once, short enough that a
 * corrected drawing is not stale for a week.
 */
const IMAGE_MAX_AGE = 3600;

/** The same, for the document. Shorter — a title is cheaper to be wrong about
 * than a picture is to fetch. */
const DOCUMENT_MAX_AGE = 300;

/**
 * Preview requests per window, per caller.
 *
 * These routes are public, hold no session and are mounted outside the tRPC
 * limiter on purpose — an unfurler counted against the same bucket as a person
 * browsing would be a card that silently stops rendering on the day a link does
 * well. That is an argument for a bucket of their own, not for no bucket:
 * drawing a picture is `deflateSync` at level 9 over 2.27 MB of scanlines,
 * which is ~9 ms of *blocked* event loop, and on the single-core droplet this
 * deploys to those are 9 ms in which nothing else this process serves gets an
 * answer — `/ready` included. The ETag is no defence on its own: a caller who
 * simply never sends `If-None-Match` never revalidates anything.
 *
 * Two requests unfurl a link — the document, then the picture — so the number
 * is dozens of shared addresses a minute from one address, which no crawler
 * reaches and a loop does immediately.
 */
const MAX_PREVIEWS = 120;

/** How long that window lasts. Fixed, like the tRPC limiter's, and with the
 * same worst-case burst of twice the ceiling across a rollover. */
const PREVIEW_WINDOW_MS = 60_000;

/**
 * One window for everyone, so a rollover is a single `clear()` — no sweep, no
 * timer holding the event loop open, and no more than one window's worth of
 * distinct callers held at once. Process-local, with the caveat that goes with
 * that: see `#/trpc-limits`.
 */
let windowEndsAt = 0;
const hits = new Map<string, number>();

/**
 * A fixed-window limit over both preview routes, keyed by caller.
 *
 * Answers in plain text rather than in the tRPC envelope `#/trpc-limits`
 * builds: nothing that reaches these two addresses parses that shape, and a
 * crawler reads the status and nothing else.
 */
export const previewRateLimit = createMiddleware(async (c, next) => {
  const now = Date.now();
  if (now >= windowEndsAt) {
    hits.clear();
    windowEndsAt = now + PREVIEW_WINDOW_MS;
  }

  const key = getClientBucket(c);
  const count = (hits.get(key) ?? 0) + 1;
  hits.set(key, count);

  if (count > MAX_PREVIEWS) {
    // Seconds, rounded up, so a client that honours it comes back inside the
    // next window rather than at its very edge.
    c.header('Retry-After', String(Math.ceil((windowEndsAt - now) / 1000)));
    return c.text('Too Many Requests', 429);
  }

  await next();
});

/**
 * The last few pictures drawn, by the tag that identifies them.
 *
 * The ETag above spares a crawler that kept its copy; this spares the case it
 * cannot, which is the common one — a link doing the rounds and fetched cold by
 * twenty readers who have never seen it. Without it every one of them pays the
 * encoder, and they arrive together.
 *
 * Keyed on the drawing rather than on the slug, so an edit misses by
 * construction and there is nothing to invalidate. Bounded by dropping the
 * oldest rather than the least recently used — `Map` iterates in insertion
 * order, and what is worth avoiding here is unbounded memory, not a few points
 * of hit rate.
 */
const RENDERED_LIMIT = 64;
const rendered = new Map<string, ArrayBuffer>();

function draw(pixels: string, etag: string): ArrayBuffer {
  const cached = rendered.get(etag);
  if (cached) return cached;

  const png = renderSpritePreview(pixels);
  // Handed over as the bytes it owns rather than as the Buffer: `Buffer` is a
  // view, and Hono takes an ArrayBuffer — passing the whole backing store of a
  // pooled allocation would send whatever else is sharing it.
  const body = png.buffer.slice(
    png.byteOffset,
    png.byteOffset + png.byteLength,
  ) as ArrayBuffer;

  if (rendered.size >= RENDERED_LIMIT) {
    const oldest = rendered.keys().next().value;
    if (oldest !== undefined) rendered.delete(oldest);
  }
  rendered.set(etag, body);

  return body;
}

/**
 * `<` and `&` are the two that would end an attribute early and let a sprite's
 * title write tags of its own. Quotes too, since every value below sits inside
 * a double-quoted attribute.
 *
 * By hand rather than through a templating library: this file emits one
 * document of a fixed shape, and a dependency whose job is to be trusted with
 * escaping is a larger thing to audit than five replacements.
 */
function escape(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * The card's own address on the app, not on this server.
 *
 * `PUBLIC_WEB_URL` rather than the request's own host, and that is the point of
 * the variable: this document is reached through a proxy, under a name this
 * process never sees, and a canonical built from a forwarded header is a
 * canonical an attacker can set.
 */
function appUrl(path: string): string {
  return `${env.PUBLIC_WEB_URL.replace(/\/$/, '')}${path}`;
}

/** The name the addresses above are written under, for the one comparison
 * `isAppAddress` makes. */
const APP_HOST = new URL(env.PUBLIC_WEB_URL).host;

/**
 * Whether this document is being read at the very address it points at.
 *
 * The refresh below exists to move a person off *this server's* name and onto
 * the app's. Under the app's own name it would do the opposite: `url` is then
 * byte-identical to what was asked for, and the reader is sent back to a page
 * they are already on, forever. That reader is not hypothetical — the proxy's
 * user-agent list matches on substrings, and `Pinterest`, `WhatsApp`,
 * `Mastodon` and `Bluesky` are all names a real in-app browser puts in its own
 * user-agent. `deploy/caddy/Caddyfile` keeps navigations out of that list;
 * this is the half that holds without it.
 *
 * Read from the forwarded host, which is not trusted for the canonical URL and
 * is not trusted here either — it decides nothing but whether one tag is
 * emitted, and a spoofed one costs the refresh and leaves the link in the body.
 * That is the safe way to be wrong.
 */
function isAppAddress(host: string | undefined): boolean {
  return host === APP_HOST;
}

function document(
  slug: string,
  sprite: SpritePreview,
  locale: Locale,
  atAppAddress: boolean,
): string {
  const url = appUrl(`/s/${encodeURIComponent(slug)}`);
  const image = `${url}/og.png`;
  const title = escape(sprite.title);
  // The byline is the description, because it is the one thing a card can add
  // that the title and the picture do not already say. Without an author — a
  // drawing this gallery inherited — there is nothing to claim, so the site's
  // own line stands in rather than a sentence naming nobody.
  //
  // Through `@repo/i18n` like every other sentence, and this one has more claim
  // on being there than most: it is what a stranger reads under a link they
  // were sent, in the language their unfurler asked for. Escaped after the
  // placeholders are filled, so the escaping covers the title and the name and
  // not only the wording around them.
  const t = createTranslator(locale);
  const description = sprite.authorName
    ? escape(
        t('sprite.preview.description', {
          title: sprite.title,
          author: sprite.authorName,
        }),
      )
    : escape(t('app.description'));

  const refresh = atAppAddress
    ? ''
    : `\n    <meta http-equiv="refresh" content="0; url=${url}" />`;

  return `<!doctype html>
<html lang="${escape(locale)}">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <link rel="canonical" href="${url}" />
    <meta name="description" content="${description}" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="${escape(t('app.name'))}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:width" content="${PREVIEW_WIDTH}" />
    <meta property="og:image:height" content="${PREVIEW_HEIGHT}" />
    <meta property="og:image:alt" content="${title}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${image}" />${refresh}
  </head>
  <body>
    <h1>${title}</h1>
    <p>${description}</p>
    <a href="${url}">${title}</a>
  </body>
</html>
`;
}

/**
 * The read behind both routes, with a missing drawing told apart from a broken
 * server.
 *
 * `getSpritePreview` answers a slug nobody may open with `NOT_FOUND` — a draft,
 * a banned drawing, a closed author, an address that never existed — and that
 * is this route's 404 and nothing to report. Anything else is an incident, and
 * is left to throw: reported as a miss it would look exactly like a slug that
 * was never published, so every card on the site would stop rendering with the
 * one signal that says why thrown away. These routes are outside the tRPC
 * mount, so its `onError` never sees them; `app.onError` does.
 */
async function readSprite(
  slug: string,
  t: TranslateFn,
): Promise<SpritePreview | null> {
  try {
    return await getSpritePreview({ slug, t });
  } catch (error) {
    if (error instanceof TRPCError && error.code === 'NOT_FOUND') return null;
    throw error;
  }
}

/**
 * The document a crawler reads instead of the app's shell.
 *
 * A miss is a plain 404 with no body worth reading: the address either names a
 * drawing anyone may see or it does not, and an unfurler has nothing to do with
 * the difference between « never existed », « still a draft » and « taken out
 * of the gallery ». Telling the three apart here is exactly the leak the read
 * itself is written to avoid.
 */
preview.get('/s/:slug', async (c) => {
  const locale = resolveLocale(c.req.header('accept-language'));
  const t = createTranslator(locale);

  const sprite = await readSprite(c.req.param('slug'), t);

  if (!sprite) return c.notFound();

  c.header('Cache-Control', `public, max-age=${DOCUMENT_MAX_AGE}`);
  return c.html(
    document(
      c.req.param('slug'),
      sprite,
      locale,
      isAppAddress(c.req.header('host')),
    ),
  );
});

/**
 * The picture the document points at.
 *
 * Served under the app's own name rather than this server's, which is what the
 * Caddy matcher is for: an image beside the page that names it is same-origin
 * with it, and never meets the API's own resource policy at all. For the
 * clients it does meet — the ones that hotlink a card's picture rather than
 * proxying it — `previewImageHeaders` above is the exception.
 */
preview.get('/s/:slug/og.png', async (c) => {
  const t = createTranslator(resolveLocale(c.req.header('accept-language')));

  const sprite = await readSprite(c.req.param('slug'), t);

  if (!sprite) return c.notFound();

  // Over the drawing rather than over a timestamp, because the drawing is all
  // the renderer reads: the same sixty-four characters give the same bytes, so
  // this tag is wrong only when the picture genuinely is.
  const etag = `"${createHash('sha256').update(sprite.pixels).digest('hex').slice(0, 16)}"`;

  c.header('Cache-Control', `public, max-age=${IMAGE_MAX_AGE}`);
  c.header('ETag', etag);

  // Answered before anything is drawn, which is the whole point of the tag: a
  // crawler that comes back to a card it already has costs a database read and
  // no encoder at all.
  if (c.req.header('if-none-match') === etag) return c.body(null, 304);

  c.header('Content-Type', 'image/png');

  return c.body(draw(sprite.pixels, etag));
});
