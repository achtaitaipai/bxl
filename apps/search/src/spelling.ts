import { fold } from '@repo/contract/slug';

/** Longer than any word anybody searches; `fold` wants a limit. */
const WORD_MAX_LENGTH = 64;

/** Below this a word has too many neighbours for the nearest one to mean anything. */
const MIN_LENGTH = 4;

/** Where a word used in a title but absent from the dictionary ranks. */
const TITLE_WORD_RANK = 20_000;

/** One edit weighs more than any difference in frequency… */
const EDIT_COST = 100_000;
/** …and a different first letter, which is rarely the one mistyped, a third of one. */
const FIRST_LETTER_COST = 30_000;

export type Dictionary = {
  /** Folded, most frequent first. */
  keys: string[];
  /** The same words as they are written, accents included. */
  words: string[];
};

const foldWord = (word: string) => fold(word, WORD_MAX_LENGTH);

/** Same sound, other spelling: « elefant » is « elephant » before « elegant ». */
const sound = (key: string) =>
  key.replaceAll('ph', 'f').replaceAll('y', 'i').replace(/(.)\1/g, '$1');

/**
 * How many letters to add, drop, change or swap to go from one word to the
 * other — or `Infinity` as soon as it is known to be more than `max`.
 */
export function distance(from: string, to: string, max: number): number {
  if (Math.abs(from.length - to.length) > max) return Infinity;

  let beforeLast: number[] = [];
  let last = Array.from({ length: to.length + 1 }, (_, index) => index);

  for (let row = 1; row <= from.length; row += 1) {
    const current = [row];

    for (let column = 1; column <= to.length; column += 1) {
      const changed = from[row - 1] === to[column - 1] ? 0 : 1;
      let cost = Math.min(
        (last[column] ?? Infinity) + 1,
        (current[column - 1] ?? Infinity) + 1,
        (last[column - 1] ?? Infinity) + changed,
      );
      if (
        row > 1 &&
        column > 1 &&
        from[row - 1] === to[column - 2] &&
        from[row - 2] === to[column - 1]
      ) {
        cost = Math.min(cost, (beforeLast[column - 2] ?? Infinity) + 1);
      }
      current[column] = cost;
    }

    if (Math.min(...current) > max) return Infinity;
    beforeLast = last;
    last = current;
  }

  const total = last[to.length] ?? Infinity;
  return total > max ? Infinity : total;
}

export type Spelling = {
  /** The query with every unknown word replaced by its nearest neighbour. */
  used: string;
  /** Whether every word of it is one the dictionary holds. */
  known: boolean;
};

/**
 * Puts a query back into words that exist.
 *
 * The model reads « drapeu » as noise, where a reader sees a flag with a letter
 * missing. Words of the dictionary are left alone, and so is every word some
 * title uses — a gallery has names in it no dictionary knows, and those are
 * handed over with the query rather than kept here: this service stores nothing.
 */
export function loadSpelling({ keys, words }: Dictionary) {
  const dictionary = new Map(
    keys.map((key, rank) => [key, { word: words[rank] ?? key, rank }]),
  );

  const nearest = (word: string, titles: ReadonlySet<string>): string => {
    const key = foldWord(word);
    // Part by part, as titles are handed over: « e-mail » is two known words.
    const isKnown = (part: string) =>
      part.length < MIN_LENGTH || dictionary.has(part) || titles.has(part);
    if (key.split('-').every(isKnown)) return word;

    // The beginning of a title is a title being typed, not a mistake.
    for (const title of titles) if (title.startsWith(key)) return word;

    const max = key.length > 7 ? 2 : 1;
    const keySound = sound(key);
    let best = word;
    let bestCost = Infinity;

    const consider = (candidate: string, written: string, rank: number) => {
      const edits =
        sound(candidate) === keySound ? 0.5 : distance(key, candidate, max);
      const cost =
        edits * EDIT_COST +
        (candidate[0] === key[0] ? 0 : FIRST_LETTER_COST) +
        rank;
      if (cost < bestCost) {
        bestCost = cost;
        best = written;
      }
    };

    for (const [candidate, { word: written, rank }] of dictionary) {
      consider(candidate, written, rank);
    }
    for (const title of titles) {
      if (title.length >= MIN_LENGTH && !dictionary.has(title)) {
        consider(title, title, TITLE_WORD_RANK);
      }
    }

    return best;
  };

  return (
    query: string,
    { exact, titleWords }: { exact: boolean; titleWords: string[] },
  ): Spelling => {
    const titles = new Set(titleWords);
    const typed = query.trim().split(/\s+/);
    const used = exact ? typed : typed.map((word) => nearest(word, titles));

    return {
      used: used.join(' '),
      known: used.every((word) =>
        foldWord(word)
          .split('-')
          .every((part) => dictionary.has(part)),
      ),
    };
  };
}
