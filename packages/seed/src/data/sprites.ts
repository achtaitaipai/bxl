import type { SpriteCategory } from '@repo/contract/sprite';

/*
 * The demo drawings. Four per category, which is enough for every filter chip
 * to show something and — at 32 — more than one page, so the feed's keyset
 * cursor is exercised by simply scrolling.
 *
 * The palette, index by index:
 *   0 noir   1 blanc   2 gris    3 bleu   4 rouge
 *   5 jaune  6 orange  7 vert    8 rose   9 marron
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
   * The drawing this one was started from, named by its slug — « repartir de ce
   * dessin », as the gallery would have recorded it.
   *
   * A handful of these, because the fiche counts them and opens the list behind
   * the count: without one in the demo data nobody — no developer opening the
   * app, no test — ever sees that half of the page. `index.ts` resolves the slug
   * to the id it minted, and refuses a name that is not in this list or that
   * appears below the sprite claiming it.
   */
  forkedFrom?: string;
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
  // Voyages & lieux
  {
    title: 'Montgolfière',
    slug: 'montgolfiere',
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
    title: 'Petite maison',
    slug: 'petite-maison',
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
    title: 'Voilier',
    slug: 'voilier',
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
    title: 'Fusée',
    slug: 'fusee',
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

  // Personnes
  {
    title: 'Sourire',
    slug: 'sourire',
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
    title: 'Fantôme',
    slug: 'fantome',
    // Le sourire, repris et vidé de ses yeux.
    forkedFrom: 'sourire',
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
    title: 'Petit bonhomme',
    slug: 'petit-bonhomme',
    // Le robot, ramené à un bonhomme.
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

  // Nourriture & boissons
  {
    title: 'Café serré',
    slug: 'cafe-serre',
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
    title: 'Pomme',
    slug: 'pomme',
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
    title: 'Part de pizza',
    slug: 'part-de-pizza',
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
    title: 'Cerises',
    slug: 'cerises',
    // La pomme, dédoublée.
    forkedFrom: 'pomme',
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

  // Animaux & nature
  {
    title: 'Petit arbre',
    slug: 'petit-arbre',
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
    title: 'Chat',
    slug: 'chat',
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
    title: 'Poisson',
    slug: 'poisson',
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
    title: 'Fleur',
    slug: 'fleur',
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

  // Objets
  {
    title: 'Épée',
    slug: 'epee',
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
    title: 'Clé',
    slug: 'cle',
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
    title: 'Bombe',
    slug: 'bombe',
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

  // Symboles
  {
    title: 'Cœur',
    slug: 'coeur',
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
    title: 'Étoile',
    slug: 'etoile',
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
    title: 'Éclair',
    slug: 'eclair',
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
    title: 'Flèche',
    slug: 'fleche',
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

  // Tuiles
  {
    title: 'Damier',
    slug: 'damier',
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
    title: 'Briques',
    slug: 'briques',
    // Le damier, décalé d'une rangée sur deux.
    forkedFrom: 'damier',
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
    title: 'Herbe',
    slug: 'herbe',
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
    title: 'Eau',
    slug: 'eau',
    // L'herbe, retournée et repeinte.
    forkedFrom: 'herbe',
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

  // Abstrait
  {
    title: 'Dégradé',
    slug: 'degrade',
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
    title: 'Spirale',
    slug: 'spirale',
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
    title: 'Diagonales',
    slug: 'diagonales',
    // Le damier encore, penché.
    forkedFrom: 'damier',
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
  {
    title: 'Confettis',
    slug: 'confettis',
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
