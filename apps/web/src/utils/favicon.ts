/**
 * The tab's icon: the same pixel the header shows beside the wordmark, in the
 * same colour.
 *
 * An SVG data URI rather than a canvas PNG: the drawing is one rectangle, so it
 * costs no encoder, no object URL and nothing to revoke, and it stays sharp at
 * whatever size the browser asks for.
 *
 * A `viewBox` of 8, which is the sprite grid: the mark is one pixel of it — the
 * same eight units `scripts/preview-assets.ts` writes the file under `public/`
 * with, so the icon this replaces and the one it draws are the same shape in
 * different colours. A tab that changed *shape* a beat after load would read as
 * a glitch; changing colour is what the mark does when it is clicked.
 */
function iconHref(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="${color}"/></svg>`;

  // Encoded rather than inlined raw: a palette colour starts with `#`, which in
  // a URI opens a fragment — the icon would be a document that ends at `fill="`.
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** The size `index.html` declares for the file this stands in for. */
const PNG_SIZE = 32;

/**
 * The same square as a PNG, for the clients that do not render an SVG icon.
 *
 * `index.html` declares both, and the second is not decoration: a browser
 * without SVG-favicon support takes the file under `public/` and would be left
 * with nothing at all if the links written here only ever offered an SVG. So
 * the fallback is rebuilt in the same colour rather than dropped.
 *
 * A canvas, which is the thing this file otherwise avoids — one rectangle needs
 * no encoder — but there is no other way to put a PNG of an arbitrary colour in
 * a data URI from the browser: `@repo/png` writes through `node:zlib` and is
 * server-side by construction. It costs one 32×32 draw per colour change, and
 * `null` on the browsers that answer no context, which leaves the SVG alone
 * rather than failing the call.
 */
function pngHref(color: string): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = PNG_SIZE;
  canvas.height = PNG_SIZE;

  const context = canvas.getContext('2d');
  if (!context) return null;

  context.fillStyle = color;
  context.fillRect(0, 0, PNG_SIZE, PNG_SIZE);

  // Never tainted — nothing external is drawn — so this cannot throw the
  // SecurityError a canvas that has read an image would.
  return canvas.toDataURL('image/png');
}

export function setFavicon(color: string): void {
  // Every one of them, not the first: `index.html` declares an SVG and a 32px
  // PNG — the icon a visitor sees before this runs, and the one a bookmark, a
  // crawler and a tab whose script never loaded are left with. Rewriting the
  // first and leaving the second behind would let a browser prefer the file on
  // disk over the link written here, and the tab would hold the resting colour
  // while the mark beside the wordmark showed another.
  //
  // `rel~="icon"` rather than `rel="icon"`, so a `rel="shortcut icon"` added
  // later is caught too — the attribute is a space-separated list.
  for (const link of document.querySelectorAll('link[rel~="icon"]')) {
    link.remove();
  }

  // Both of them replaced, in the order the resting state declares them: what
  // is removed above is a pair, and putting one back would take the fallback
  // away from the readers it is there for the moment the app mounts.
  const png = pngHref(color);
  const icons = [
    { type: 'image/svg+xml', href: iconHref(color), sizes: '' },
    ...(png
      ? [{ type: 'image/png', href: png, sizes: `${PNG_SIZE}x${PNG_SIZE}` }]
      : []),
  ];

  for (const icon of icons) {
    const link = document.createElement('link');
    link.rel = 'icon';
    link.type = icon.type;
    if (icon.sizes) link.sizes.add(icon.sizes);
    link.href = icon.href;
    document.head.append(link);
  }
}
