# `@repo/png`

A dependency-free PNG writer for flat, hand-composed images.

It writes one shape of file and no other: truecolour, eight bits a channel, no
alpha, no interlacing, every row filtered with « none ». It does not read PNGs,
does not resample, does not draw a curve or a glyph, and has no notion of a
layer. The one thing it draws rather than encodes is `drawGrid` — flat square
cells and the hard offset shadow under them, which is the whole vocabulary of
pixel art and is why no rasteriser is wanted here. What it is for is images made of rectangles that a caller has already
composited onto an opaque ground — a sprite blown up to a link preview, a grid
of them on a card — where reaching for `sharp` or `@resvg/resvg-js` would put
tens of megabytes of native module on a droplet with a gigabyte of memory, to
draw squares.

Anything that needs a real rasteriser needs a real rasteriser. This is the floor
below that, and it is deliberately too small to grow into one.

## Exports

| Import      | Contains                                                                 |
| ----------- | ------------------------------------------------------------------------ |
| `@repo/png` | `PixelBuffer`, `encodePng`, `drawGrid`, and the colour helpers they want |

One entry, because there is one idea here: fill a buffer, then encode it. A
second subpath would be a seam between two halves that are never used apart.

```ts
import { PixelBuffer, encodePng, parseHex } from '@repo/png';

const canvas = new PixelBuffer(64, 64);
canvas.fill(0, 0, 64, 64, parseHex('#f8f9fa'));
canvas.fill(16, 16, 32, 32, parseHex('#fa5252'));

await writeFile('square.png', encodePng(canvas));
```

`PixelBuffer` carries PNG's own per-row filter byte in its backing buffer, so
`encodePng` hands it straight to `deflate` without copying it. That is why the
canvas is a class with a `set` rather than a plain `Uint8Array` the caller
indexes: the layout is the format's, and it should not leak.

`drawGrid` is handed a `colorAt(column, row)` and never learns what is behind
it. That is the seam: `packages/api`'s per-sprite link preview and `apps/web`'s
card generator both draw sprites through it, and neither one knows about the
other.

## Adding a helper

1. Write it in `src/encode.ts` if it is about colour or about the file, in
   `src/grid.ts` if it is about what lands on the canvas.
2. Re-export it from `src/index.ts`.

A helper that knows what is being drawn — a palette, a sixty-four character
string, a category — belongs in the caller instead. The rule that keeps this
package small is that nothing in it may name a sprite.
