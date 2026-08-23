import type { SpriteCategory } from '@repo/contract/sprite';

/*
 * The demo drawings. Four per category, which is enough for every filter chip
 * to show something and — at 32 — more than one page, so the feed's keyset
 * cursor is exercised by simply scrolling. Plus one, `inherited`, which is a
 * thirty-third rather than one of the thirty-two: it stands for a state, not for
 * a category, and taking a slot would have left a chip one drawing short.
 *
 * The palette, index by index:
 *   0 black  1 white   2 grey    3 blue   4 red
 *   5 yellow 6 orange  7 green   8 pink   9 brown
 *   - transparent
 */

export type SeedSprite = {
  title: string;
  /**
   * Written by hand rather than derived, for the same reason `likeCount` is
   * computed in `index.ts`: these rows go in through drizzle, not through the
   * procedure that owns the derivation. Keep them in step with `slugify`.
   */
  slug: string;
  pixels: string;
  category: SpriteCategory;
  /**
   * The drawing this one was started from, named by its slug — « start from this
   * drawing », as the gallery would have recorded it.
   *
   * A handful of these, because the fiche counts them and opens the list behind
   * the count: without one in the demo data nobody — no developer opening the
   * app, no test — ever sees that half of the page. `index.ts` resolves the slug
   * to the id it minted, and refuses a name that is not in this list or that
   * appears below the sprite claiming it.
   */
  forkedFrom?: string;
  /**
   * A drawing this gallery inherited rather than one somebody here made: it goes
   * in with `author_id` null, the way the sprites of the version before this one
   * did.
   *
   * One of them, and it earns its row. That state is reachable by no gesture in
   * the app — nothing creates a sprite without an author — so without a seeded
   * one, nobody running this locally ever sees what an unsigned drawing looks
   * like, and `claim.spec.ts` has nothing to claim. It is also the one seed
   * sprite a spec *consumes*: claiming is one-way, so the run that takes it
   * leaves it authored until the next `db:seed`.
   */
  inherited?: true;
};

/**
 * Eight rows of eight, so the source reads like the drawing.
 *
 * Checked rather than trusted: a mistyped row is a 63-character sprite the
 * column would accept and the editor would silently pad — a bug that only shows
 * up as a drawing subtly sliding one pixel to the left.
 */
function draw(...rows: readonly string[]): string {
  const pixels = rows.join('');

  if (rows.length !== 8 || pixels.length !== 64 || !/^[-0-9]+$/.test(pixels)) {
    throw new Error(`Malformed sprite:\n${rows.join('\n')}`);
  }

  return pixels;
}

export const SPRITES: SeedSprite[] = [
  // Travel & places
  {
    title: 'Hot air balloon',
    slug: 'hot-air-balloon',
    category: 'travel-places',
    pixels: draw(
      '--4444--',
      '-455554-',
      '45555554',
      '45555554',
      '-455554-',
      '--4444--',
      '---99---',
      '--9999--',
    ),
  },
  {
    title: 'Little house',
    slug: 'little-house',
    category: 'travel-places',
    pixels: draw(
      '---44---',
      '--4444--',
      '-444444-',
      '44444444',
      '-111111-',
      '-119911-',
      '-119911-',
      '-111111-',
    ),
  },
  {
    title: 'Sailboat',
    slug: 'sailboat',
    category: 'travel-places',
    pixels: draw(
      '---9----',
      '---91---',
      '---911--',
      '---9111-',
      '---9----',
      '-999999-',
      '--3333--',
      '33333333',
    ),
  },
  {
    title: 'Rocket',
    slug: 'rocket',
    category: 'travel-places',
    pixels: draw(
      '---44---',
      '---11---',
      '--1111--',
      '--1111--',
      '--1111--',
      '-411114-',
      '--6666--',
      '---66---',
    ),
  },

  // People
  {
    title: 'Smile',
    slug: 'smile',
    category: 'people',
    pixels: draw(
      '--5555--',
      '-555555-',
      '55055055',
      '55555555',
      '50555505',
      '55000055',
      '-555555-',
      '--5555--',
    ),
  },
  {
    title: 'Ghost',
    slug: 'ghost',
    // The smile, taken up again and emptied of its eyes.
    forkedFrom: 'smile',
    category: 'people',
    pixels: draw(
      '--1111--',
      '-111111-',
      '11011011',
      '11111111',
      '11111111',
      '11111111',
      '11111111',
      '1-11-11-',
    ),
  },
  {
    title: 'Robot',
    slug: 'robot',
    category: 'people',
    pixels: draw(
      '--2222--',
      '-222222-',
      '-232232-',
      '-222222-',
      '-200002-',
      '-222222-',
      '--2222--',
      '--2--2--',
    ),
  },
  {
    title: 'Little guy',
    slug: 'little-guy',
    // The robot, brought back down to a little guy.
    forkedFrom: 'robot',
    category: 'people',
    pixels: draw(
      '--6666--',
      '--6006--',
      '--6666--',
      '-333333-',
      '33333333',
      '--3333--',
      '--3--3--',
      '--9--9--',
    ),
  },

  // Food & drink
  {
    title: 'Café',
    slug: 'cafe',
    category: 'food-drink',
    pixels: draw(
      '--------',
      '--2--2--',
      '--2--2--',
      '-111111-',
      '-1999912',
      '-1999912',
      '--1111--',
      '--------',
    ),
  },
  {
    title: 'Apple',
    slug: 'apple',
    category: 'food-drink',
    pixels: draw(
      '---97---',
      '--4444--',
      '-444444-',
      '44444444',
      '44444444',
      '44444444',
      '-444444-',
      '--4444--',
    ),
  },
  {
    title: 'Pizza slice',
    slug: 'pizza-slice',
    category: 'food-drink',
    pixels: draw(
      '99999999',
      '66666666',
      '-646646-',
      '-666666-',
      '--6446--',
      '--6666--',
      '---66---',
      '--------',
    ),
  },
  {
    title: 'Cherries',
    slug: 'cherries',
    // The apple, doubled.
    forkedFrom: 'apple',
    category: 'food-drink',
    pixels: draw(
      '---77---',
      '--7--7--',
      '-7----7-',
      '-4----4-',
      '444--444',
      '444--444',
      '-4----4-',
      '--------',
    ),
  },

  // Animals & nature
  {
    title: 'Little tree',
    slug: 'little-tree',
    category: 'animals-nature',
    pixels: draw(
      '--7777--',
      '-777777-',
      '77777777',
      '-777777-',
      '--7777--',
      '---99---',
      '---99---',
      '--9999--',
    ),
  },
  {
    title: 'Cat',
    slug: 'cat',
    category: 'animals-nature',
    pixels: draw(
      '-2----2-',
      '-22--22-',
      '-222222-',
      '-202202-',
      '-222222-',
      '-220022-',
      '-222222-',
      '--2--2--',
    ),
  },
  {
    title: 'Fish',
    slug: 'fish',
    category: 'animals-nature',
    pixels: draw(
      '--------',
      '--666--6',
      '-66666-6',
      '-6066666',
      '-6666666',
      '-66666-6',
      '--666--6',
      '--------',
    ),
  },
  {
    title: 'Flower',
    slug: 'flower',
    category: 'animals-nature',
    pixels: draw(
      '--8--8--',
      '-888888-',
      '-885588-',
      '-888888-',
      '--8--8--',
      '---7----',
      '---7----',
      '--777---',
    ),
  },

  // Objects
  {
    title: 'Sword',
    slug: 'sword',
    category: 'objects',
    pixels: draw(
      '---22---',
      '---22---',
      '---22---',
      '---22---',
      '-999999-',
      '---99---',
      '---99---',
      '--9999--',
    ),
  },
  {
    title: 'Key',
    slug: 'key',
    category: 'objects',
    pixels: draw(
      '--55----',
      '-5--5---',
      '-5--5---',
      '--55----',
      '---5----',
      '---5----',
      '---555--',
      '---5-5--',
    ),
  },
  {
    title: 'Bomb',
    slug: 'bomb',
    category: 'objects',
    pixels: draw(
      '------55',
      '-----5--',
      '--000---',
      '-00000--',
      '0000000-',
      '0002000-',
      '0000000-',
      '-00000--',
    ),
  },
  {
    title: 'Potion',
    slug: 'potion',
    category: 'objects',
    pixels: draw(
      '--1--1--',
      '--1--1--',
      '--1111--',
      '-111111-',
      '-133331-',
      '-133331-',
      '-133331-',
      '--1111--',
    ),
  },

  // Symbols
  {
    title: 'Heart',
    slug: 'heart',
    category: 'symbols',
    pixels: draw(
      '-44--44-',
      '44444444',
      '44444444',
      '44444444',
      '-444444-',
      '--4444--',
      '---44---',
      '--------',
    ),
  },
  {
    title: 'Star',
    slug: 'star',
    category: 'symbols',
    pixels: draw(
      '---55---',
      '---55---',
      '55555555',
      '-555555-',
      '--5555--',
      '-55--55-',
      '-5----5-',
      '--------',
    ),
  },
  {
    title: 'Lightning bolt',
    slug: 'lightning-bolt',
    category: 'symbols',
    pixels: draw(
      '----55--',
      '---55---',
      '--55----',
      '-555555-',
      '----55--',
      '---55---',
      '--55----',
      '-5------',
    ),
  },
  {
    title: 'Arrow',
    slug: 'arrow',
    category: 'symbols',
    pixels: draw(
      '---33---',
      '--3333--',
      '-333333-',
      '33333333',
      '---33---',
      '---33---',
      '---33---',
      '---33---',
    ),
  },

  // Tiles
  {
    title: 'Checkerboard',
    slug: 'checkerboard',
    category: 'tiles',
    pixels: draw(
      '02020202',
      '20202020',
      '02020202',
      '20202020',
      '02020202',
      '20202020',
      '02020202',
      '20202020',
    ),
  },
  {
    title: 'Bricks',
    slug: 'bricks',
    // The checkerboard, every other row shifted.
    forkedFrom: 'checkerboard',
    category: 'tiles',
    pixels: draw(
      '22222222',
      '99929992',
      '99929992',
      '22222222',
      '29992999',
      '29992999',
      '22222222',
      '99929992',
    ),
  },
  {
    title: 'Grass',
    slug: 'grass',
    category: 'tiles',
    pixels: draw(
      '-7-7--7-',
      '77777777',
      '77777777',
      '79777797',
      '99999999',
      '99999999',
      '99929999',
      '99999999',
    ),
  },
  {
    title: 'Water',
    slug: 'water',
    // The grass, turned over and repainted.
    forkedFrom: 'grass',
    category: 'tiles',
    pixels: draw(
      '33333333',
      '31133113',
      '33333333',
      '33113311',
      '33333333',
      '31133113',
      '33333333',
      '33113311',
    ),
  },

  // Abstract
  {
    title: 'Gradient',
    slug: 'gradient',
    category: 'abstract',
    pixels: draw(
      '44444444',
      '66666666',
      '55555555',
      '77777777',
      '33333333',
      '88888888',
      '22222222',
      '00000000',
    ),
  },
  {
    title: 'Spiral',
    slug: 'spiral',
    category: 'abstract',
    pixels: draw(
      '88888888',
      '8------8',
      '8-8888-8',
      '8-8--8-8',
      '8-8-88-8',
      '8-8----8',
      '8-888888',
      '8-------',
    ),
  },
  {
    title: 'Diagonals',
    slug: 'diagonals',
    // The checkerboard again, tilted.
    forkedFrom: 'checkerboard',
    category: 'abstract',
    pixels: draw(
      '-33--33-',
      '3--33--3',
      '--33--33',
      '33--33--',
      '-33--33-',
      '3--33--3',
      '--33--33',
      '33--33--',
    ),
  },
  // The thirty-third, and the only one nobody signed — see `inherited` above.
  // Deliberately not `abstract`: that category is this version's own addition,
  // and a drawing the old gallery never had a name for could not have come from
  // it.
  {
    title: 'Wooden crate',
    slug: 'wooden-crate',
    category: 'objects',
    inherited: true,
    pixels: draw(
      '99999999',
      '9------9',
      '9-9--9-9',
      '9--99--9',
      '9--99--9',
      '9-9--9-9',
      '9------9',
      '99999999',
    ),
  },
  {
    title: 'Confetti',
    slug: 'confetti',
    category: 'abstract',
    pixels: draw(
      '-4--6--5',
      '--8--7--',
      '3--5--9-',
      '-6--4--8',
      '--7--3--',
      '5--9--6-',
      '-3--8--4',
      '--6--5--',
    ),
  },
];
