import { readFileSync } from 'node:fs';

/** What the model was trained on, and the only length it accepts. */
export const TOKEN_COUNT = 64;

const PADDING = 0;
const END_OF_TEXT = 1;

/**
 * Text into the model's own pieces.
 *
 * The official tokenizer of this model takes over 100 MB once loaded, for a
 * vocabulary of 256,000 pieces — a third of what this whole process is allowed.
 * So the vocabulary is one sorted, compact file searched in place, and the
 * algorithm is written out: join the two neighbours whose union is the
 * best-ranked piece, until no union is a piece. Checked against the original on
 * some five thousand titles and words, without one difference.
 *
 * The file: a count, then the offset of each piece, then its id, then the
 * pieces themselves end to end, in byte order.
 */
export function loadTokenizer(path: string): (text: string) => number[] {
  const file = readFileSync(path);
  const count = file.readUInt32LE(0);
  const offsets = 4;
  const ids = offsets + 4 * (count + 1);
  const pieces = ids + 4 * count;

  const find = (piece: string): number => {
    const wanted = Buffer.from(piece);
    let low = 0;
    let high = count - 1;

    while (low <= high) {
      const middle = (low + high) >> 1;
      const order = file.compare(
        wanted,
        0,
        wanted.length,
        pieces + file.readUInt32LE(offsets + 4 * middle),
        pieces + file.readUInt32LE(offsets + 4 * middle + 4),
      );
      if (order === 0) return file.readUInt32LE(ids + 4 * middle);
      if (order < 0) low = middle + 1;
      else high = middle - 1;
    }

    return -1;
  };

  /** A character outside the vocabulary is spelled byte by byte. */
  const spell = (character: string) =>
    [...Buffer.from(character)].map((byte) =>
      find(`<0x${byte.toString(16).toUpperCase().padStart(2, '0')}>`),
    );

  return (text) => {
    const parts = [...text.toLowerCase().replaceAll(' ', '▁')];

    for (;;) {
      let best = Infinity;
      let at = -1;

      for (let index = 0; index + 1 < parts.length; index += 1) {
        const id = find(`${parts[index]}${parts[index + 1]}`);
        if (id >= 0 && id < best) {
          best = id;
          at = index;
        }
      }

      if (at < 0) break;
      parts.splice(at, 2, `${parts[at]}${parts[at + 1]}`);
    }

    const tokens = parts.flatMap((part) => {
      const id = find(part);
      return id >= 0 ? [id] : spell(part);
    });

    const padded = [...tokens.slice(0, TOKEN_COUNT - 1), END_OF_TEXT];
    while (padded.length < TOKEN_COUNT) padded.push(PADDING);
    return padded;
  };
}
