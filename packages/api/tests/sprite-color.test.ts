import { describe, expect, it } from 'vitest';
import {
  PIXEL_LENGTH,
  SPRITE_COLOR_SPECTRUM,
  TRANSPARENT_PIXEL,
} from '@repo/contract/sprite';
import { caller } from '#tests/helpers/caller';
import { createSpriteRow, createUser } from '#tests/helpers/db';

/** The palette characters, by the name this file calls them by. */
const RED = '4';
const ORANGE = '6';
const GREEN = '7';
const BLUE = '3';
const WHITE = '1';
const BLACK = '0';

// Enough of one colour that the four counter pixels below cannot outweigh it,
// and short enough to leave room for them.
const BODY_LENGTH = PIXEL_LENGTH - 4;

let sequence = 0;

/**
 * A drawing made almost entirely of one colour, and of a colour no other row
 * here is made of.
 *
 * `sprite_pixels_unique` is why the counter is there: two sprites mostly red
 * are still two drawings. It occupies the last four pixels, whose own colours
 * are counted like any other — 60 against 4 is what keeps them from deciding
 * the sort.
 */
function mostly(char: string): string {
  sequence += 1;

  return char.repeat(BODY_LENGTH) + String(sequence).padStart(4, '0').slice(-4);
}

/** Half one colour, half another — the drawing that ties on the count. */
function half(first: string, second: string): string {
  return first.repeat(PIXEL_LENGTH / 2) + second.repeat(PIXEL_LENGTH / 2);
}

const byColor = (limit = 50, cursor?: string) =>
  caller()
    .sprite.list({ limit, sort: 'color', cursor })
    .then((page) => ({ ...page, ids: page.items.map((item) => item.id) }));

describe('sprite colour spectrum', () => {
  // The tuple is the third place the encoding is written down — `@repo/ui` owns
  // the palette, `@repo/contract` restates its length and its transparent
  // character, and this restates its order. A colour dropped or written twice
  // is what that costs, and it would show as a feed quietly missing a rank
  // rather than as a failure.
  it('names every palette colour exactly once', () => {
    expect([...SPRITE_COLOR_SPECTRUM].sort()).toEqual([...'0123456789']);
  });

  it('never claims the transparent pixel as a colour', () => {
    expect(SPRITE_COLOR_SPECTRUM).not.toContain(TRANSPARENT_PIXEL);
  });
});

describe('sprite.list by colour', () => {
  it('walks the spectrum, whatever the drawings arrive in', async () => {
    const author = await createUser();
    // Written in an order the spectrum does not share, so a feed that simply
    // handed the rows back would fail here.
    const blue = await createSpriteRow({
      authorId: author.id,
      pixels: mostly(BLUE),
    });
    const red = await createSpriteRow({
      authorId: author.id,
      pixels: mostly(RED),
    });
    const black = await createSpriteRow({
      authorId: author.id,
      pixels: mostly(BLACK),
    });
    const green = await createSpriteRow({
      authorId: author.id,
      pixels: mostly(GREEN),
    });
    const orange = await createSpriteRow({
      authorId: author.id,
      pixels: mostly(ORANGE),
    });

    const { ids } = await byColor();

    // Red, orange, green, blue, black — the spectrum's own order, chromatic by
    // hue and then the neutrals.
    expect(ids).toEqual([red.id, orange.id, green.id, blue.id, black.id]);
  });

  it('gives a tie to the colour the spectrum reaches first', async () => {
    const author = await createUser();
    // Thirty-two pixels each: nothing but the spectrum can decide between them,
    // and it reaches white long before black.
    const tied = await createSpriteRow({
      authorId: author.id,
      pixels: half(WHITE, BLACK),
    });
    const black = await createSpriteRow({
      authorId: author.id,
      pixels: mostly(BLACK),
    });

    const { ids } = await byColor();

    expect(ids).toEqual([tied.id, black.id]);
  });

  it('orders sprites of one colour by recency, then id', async () => {
    const author = await createUser();
    const at = new Date('2026-02-01T10:00:00.000Z');
    // Same colour, so the rank ties on all three and the two columns behind it
    // are the whole ordering.
    const rows = [
      await createSpriteRow({
        authorId: author.id,
        pixels: mostly(RED),
        createdAt: at,
      }),
      await createSpriteRow({
        authorId: author.id,
        pixels: mostly(RED),
        createdAt: new Date(at.getTime() - 1),
      }),
      await createSpriteRow({
        authorId: author.id,
        pixels: mostly(RED),
        createdAt: at,
      }),
    ];

    const { ids } = await byColor();

    expect(ids).toEqual(
      [...rows]
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id),
        )
        .map((row) => row.id),
    );
  });

  it('ranks a drawing by what it is mostly made of, not by what it holds', async () => {
    const author = await createUser();
    // A blue sprite with a single red pixel in it. Red comes first in the
    // spectrum, and must not carry the sprite with it.
    const speck = await createSpriteRow({
      authorId: author.id,
      pixels: RED + BLUE.repeat(PIXEL_LENGTH - 1),
    });
    const red = await createSpriteRow({
      authorId: author.id,
      pixels: mostly(RED),
    });

    const { ids } = await byColor();

    expect(ids).toEqual([red.id, speck.id]);
  });

  it('walks every row exactly once when paginated', async () => {
    const author = await createUser();
    const rows = [
      await createSpriteRow({ authorId: author.id, pixels: mostly(RED) }),
      await createSpriteRow({ authorId: author.id, pixels: mostly(RED) }),
      await createSpriteRow({ authorId: author.id, pixels: mostly(BLUE) }),
      await createSpriteRow({ authorId: author.id, pixels: mostly(BLUE) }),
      await createSpriteRow({ authorId: author.id, pixels: mostly(BLACK) }),
    ];

    const whole = await byColor();
    const seen: string[] = [];
    let cursor: string | undefined;

    do {
      const page = await byColor(2, cursor);
      seen.push(...page.ids);
      cursor = page.nextCursor ?? undefined;
      // The loop is the assertion, so it must not be the thing that hangs.
      expect(seen.length).toBeLessThanOrEqual(rows.length);
    } while (cursor);

    // Page by page is the same feed as all at once — no duplicate and no gap
    // across the rank ties the fixture is built around.
    expect(seen).toEqual(whole.ids);
  });

  it('ranks a drawing the editor left mostly transparent by what it painted', async () => {
    const author = await createUser();
    const green = await createSpriteRow({
      authorId: author.id,
      pixels: GREEN + TRANSPARENT_PIXEL.repeat(PIXEL_LENGTH - 1),
    });
    const black = await createSpriteRow({
      authorId: author.id,
      pixels: BLACK + TRANSPARENT_PIXEL.repeat(PIXEL_LENGTH - 1),
    });

    const { ids } = await byColor();

    // One pixel each, and transparency is not a colour to be ranked among them.
    expect(ids).toEqual([green.id, black.id]);
  });
});
