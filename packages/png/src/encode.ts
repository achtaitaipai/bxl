import { deflateSync } from 'node:zlib';

/*
 * A PNG, written chunk by chunk against `node:zlib` and nothing else.
 *
 * The alternative was `sharp` or `@resvg/resvg-js`: native modules of tens of
 * megabytes, on a droplet with a gigabyte of memory that compiles nothing and
 * pulls its images prebuilt. What they would be asked to draw here is flat
 * rectangles, which is not what a rasteriser is for — there is no path to
 * flatten, no glyph to hint and no image to resample.
 *
 * Truecolour, eight bits a channel, no alpha: every caller composites onto an
 * opaque ground before it gets here, so the format never has to carry what is
 * underneath. That drops the palette chunk, the transparency chunk, and the
 * question of what a viewer that ignores them would show.
 */

/** The eight bytes every PNG opens with. The `\r\n` pair in the middle is there
 * to catch a transfer that rewrote line endings — this is a 1996 format. */
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** Three bytes a pixel: red, green, blue. */
export const CHANNELS = 3;

/**
 * PNG's own CRC-32, over a chunk's type and data but not over its length.
 *
 * The table is built once at module load: the alternative is thirty-two shifts
 * per byte, and the data chunk of a 1200×630 image is a couple of megabytes.
 */
const CRC_TABLE = (() => {
  const table = new Int32Array(256);

  for (let index = 0; index < 256; index += 1) {
    let value = index;

    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }

    table[index] = value;
  }

  return table;
})();

function crc32(bytes: Buffer): number {
  let crc = -1;

  for (const byte of bytes) {
    crc = (crc >>> 8) ^ (CRC_TABLE[(crc ^ byte) & 0xff] as number);
  }

  return (crc ^ -1) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);

  // The CRC covers the type as well as the data, which is why the two are
  // joined before it is taken rather than after.
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));

  return Buffer.concat([length, body, crc]);
}

function header(width: number, height: number): Buffer {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width, 0);
  data.writeUInt32BE(height, 4);
  data.writeUInt8(8, 8); // bit depth
  data.writeUInt8(2, 9); // colour type 2: truecolour, no alpha
  data.writeUInt8(0, 10); // compression: deflate, the only one the format has
  data.writeUInt8(0, 11); // filter method
  data.writeUInt8(0, 12); // not interlaced
  return data;
}

/**
 * A canvas to composite into, before it becomes a PNG.
 *
 * Rows carry PNG's own leading filter byte, so `encodePng` hands the buffer to
 * `deflate` without copying it — which on a 1200×630 image is two megabytes not
 * moved. `set` is what keeps that layout an implementation detail.
 */
export class PixelBuffer {
  readonly width: number;
  readonly height: number;
  /** One filter byte, then the row. See `set`. */
  private readonly stride: number;
  private readonly bytes: Buffer;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.stride = width * CHANNELS + 1;
    this.bytes = Buffer.alloc(this.stride * height);
  }

  /**
   * Paints one pixel. Out of bounds is ignored rather than thrown on: callers
   * here draw rectangles that are clipped by construction, and a bounds check
   * that throws turns a one-pixel arithmetic slip into a failed request.
   */
  set(x: number, y: number, red: number, green: number, blue: number): void {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return;

    // The `+ 1` is the filter byte, left at 0 — « none » — for every row. The
    // images this writes are flat runs, which deflate already collapses; a
    // filter would only put arithmetic between it and them.
    const at = y * this.stride + 1 + x * CHANNELS;
    this.bytes[at] = red;
    this.bytes[at + 1] = green;
    this.bytes[at + 2] = blue;
  }

  /** What is already painted there, or `null` outside the canvas. */
  get(x: number, y: number): Rgb | null {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return null;

    const at = y * this.stride + 1 + x * CHANNELS;
    return [
      this.bytes[at] as number,
      this.bytes[at + 1] as number,
      this.bytes[at + 2] as number,
    ];
  }

  fill(
    x: number,
    y: number,
    width: number,
    height: number,
    [red, green, blue]: Rgb,
  ): void {
    for (let row = y; row < y + height; row += 1) {
      for (let column = x; column < x + width; column += 1) {
        this.set(column, row, red, green, blue);
      }
    }
  }

  /**
   * Paints `color` over what is there at `alpha`, rather than replacing it.
   *
   * The only reason this buffer has a getter: a drop shadow has to darken
   * whatever ground it happens to fall on, and the caller painting that ground
   * is a step earlier and does not know where the shadow will land.
   */
  blend(x: number, y: number, color: Rgb, alpha: number): void {
    const under = this.get(x, y);
    if (!under) return;

    const [red, green, blue] = mix(under, color, alpha);
    this.set(x, y, red, green, blue);
  }

  /** The scanlines, filter bytes included, as `encodePng` wants them. */
  get scanlines(): Buffer {
    return this.bytes;
  }
}

export type Rgb = readonly [number, number, number];

/** `#rrggbb` as the three numbers everything here works in. */
export function parseHex(hex: string): Rgb {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

/** Two colours, `amount` of the way from the first to the second. */
export function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  return [
    Math.round(from[0] + (to[0] - from[0]) * amount),
    Math.round(from[1] + (to[1] - from[1]) * amount),
    Math.round(from[2] + (to[2] - from[2]) * amount),
  ];
}

/**
 * The finished file.
 *
 * Deterministic: the same buffer gives the same bytes every time, which is what
 * lets a caller hand out an ETag computed from what went in rather than from
 * what came out.
 */
export function encodePng(buffer: PixelBuffer): Buffer {
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header(buffer.width, buffer.height)),
    // Level 9 on an image this flat costs a few milliseconds and takes a
    // megapixel of rectangles under ten kilobytes — the difference between an
    // unfurler waiting on the picture and not.
    chunk('IDAT', deflateSync(buffer.scanlines, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
