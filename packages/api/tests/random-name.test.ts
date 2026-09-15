import { NAME_ADJECTIVES, NAME_CREATURES, randomName } from '@repo/auth';
import {
  HANDLE_MAX_LENGTH,
  NAME_MAX_LENGTH,
  handleFromName,
} from '@repo/contract/profile';
import { createTranslator, DEFAULT_LOCALE } from '@repo/i18n';
import { describe, expect, it } from 'vitest';

/**
 * The two word lists, walked whole.
 *
 * Here for the reason `guest-link.test.ts` gives about living here: this is the
 * tier with a runner, and `@repo/contract` and `@repo/auth` have none of their
 * own. Nothing below touches the database — the properties are about strings.
 *
 * Four thousand pairs is a few milliseconds of string work, and it buys the one
 * thing sampling cannot: a word added to either list without reading this file
 * fails the build rather than failing one sign-up, months later, for whoever
 * happened to draw it.
 */
const PAIRS = NAME_ADJECTIVES.flatMap((adjective) =>
  NAME_CREATURES.map((creature) => `${adjective} ${creature}`),
);

// The room `resolveName` hangs ` 9999` off a name that collides. A pair that
// filled `NAME_MAX_LENGTH` would have the suffix folded straight back off, and
// every candidate would collide with the address that was taken to begin with.
const SUFFIX_BUDGET = ' 9999'.length;

describe('the drawn account name', () => {
  it('is an address, whichever pair is drawn', () => {
    const unaddressable = PAIRS.filter((pair) => handleFromName(pair) === null);

    expect(unaddressable).toEqual([]);
  });

  it('leaves room for the number a collision hangs off it', () => {
    const tooLong = PAIRS.filter(
      (pair) =>
        pair.length > NAME_MAX_LENGTH - SUFFIX_BUDGET ||
        (handleFromName(pair)?.length ?? 0) > HANDLE_MAX_LENGTH - SUFFIX_BUDGET,
    );

    expect(tooLong).toEqual([]);
  });

  it('numbers a collision into an address of its own', () => {
    // What `resolveName` does with a taken pair, checked here rather than
    // against the database: the numbered candidate has to fold too, and it is
    // the pairs closest to the bound that would stop.
    const unnumberable = PAIRS.filter(
      (pair) => handleFromName(`${pair} 9999`) === null,
    );

    expect(unnumberable).toEqual([]);
  });

  it('draws a pair from the two lists', () => {
    const name = randomName();

    expect(PAIRS).toContain(name.toLowerCase());
    expect(handleFromName(name)).not.toBeNull();
  });
});

// Worded the way the sign-up hook words them — see `auth.ts` for why the
// default locale rather than a request's.
const t = createTranslator(DEFAULT_LOCALE);

const GUESTS = NAME_ADJECTIVES.map((adjective) =>
  t('auth.guest.name', { adjective }),
);

describe('the drawn guest name', () => {
  it('is an address, whichever adjective is drawn', () => {
    const unaddressable = GUESTS.filter(
      (guest) => handleFromName(guest) === null,
    );

    expect(unaddressable).toEqual([]);
  });

  it('leaves room for the number a full house hangs off it', () => {
    const unnumberable = GUESTS.filter(
      (guest) =>
        guest.length > NAME_MAX_LENGTH - SUFFIX_BUDGET ||
        handleFromName(`${guest} 9999`) === null,
    );

    expect(unnumberable).toEqual([]);
  });

  it('folds each adjective to an address of its own', () => {
    // Two adjectives folding alike would be one name offered as two, and the
    // second pick would collide into a number with the first still free.
    const handles = new Set(GUESTS.map((guest) => handleFromName(guest)));

    expect(handles.size).toBe(GUESTS.length);
  });
});
