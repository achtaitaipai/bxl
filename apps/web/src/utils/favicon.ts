/**
 * The tab's icon: the same pixel the header shows beside the wordmark, in the
 * same colour.
 *
 * There is no file to serve — `index.html` declares no icon, and the link is
 * created here on the first call. An SVG data URI rather than a canvas PNG:
 * the drawing is one rectangle, so it costs no encoder, no object URL and
 * nothing to revoke, and it stays sharp at whatever size the browser asks for.
 *
 * A `viewBox` of 8, which is the sprite grid: the mark is one pixel of it.
 */
function iconHref(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="${color}"/></svg>`;

  // Encoded rather than inlined raw: a palette colour starts with `#`, which in
  // a URI opens a fragment — the icon would be a document that ends at `fill="`.
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function setFavicon(color: string): void {
  const existing =
    document.querySelector<HTMLLinkElement>('link[rel="icon"]') ?? undefined;
  const link = existing ?? document.createElement('link');

  link.rel = 'icon';
  link.href = iconHref(color);

  if (!existing) document.head.append(link);
}
