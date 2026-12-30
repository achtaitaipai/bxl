import { DIMENSIONS } from '#/model';

/** A drawing, or a title, as the search compares it. See `calibrate`. */
export type Calibrated = { vector: Float32Array; bias: number };

/**
 * A vector that scores fairly.
 *
 * Raw similarities do not compare from one drawing to the next: a few of them —
 * a plain square, a vague blob — are a little similar to *every* word, and would
 * head every search. So each is measured against a sample of ordinary words
 * first, and what counts is how far above its own average a query lands:
 *
 *   score = (query·vector - mean) / spread
 *
 * which is `query·vector - bias` once the spread is folded into both. Whoever
 * compares them multiplies once and knows nothing of any of this. Titles go
 * through the same, which is what puts the two on one scale and lets the search
 * add them up.
 */
export function calibrate(
  vector: Float32Array,
  words: Float32Array,
): Calibrated {
  const count = words.length / DIMENSIONS;
  let sum = 0;
  let squares = 0;

  for (let word = 0; word < count; word += 1) {
    let score = 0;
    for (let index = 0; index < DIMENSIONS; index += 1) {
      score += (vector[index] ?? 0) * (words[word * DIMENSIONS + index] ?? 0);
    }
    sum += score;
    squares += score * score;
  }

  const mean = sum / count;
  const spread = Math.sqrt(squares / count - mean * mean);

  return { vector: vector.map((value) => value / spread), bias: mean / spread };
}
