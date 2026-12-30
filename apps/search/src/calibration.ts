import { DIMENSIONS } from '#/model';

/** One drawing as the search compares it. See `calibrate`. */
export type SpriteVector = { vector: Float32Array; bias: number };

/** How a vector scores against every sampled word: the average and the spread. */
function against(vector: Float32Array, words: Float32Array) {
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
  return { mean, spread: Math.sqrt(squares / count - mean * mean) };
}

/**
 * A drawing and its title, folded into one vector that scores fairly.
 *
 * Raw similarities do not compare from one drawing to the next: a few of them —
 * a plain square, a vague blob — are a little similar to *every* word, and would
 * head every search. So each is measured against a sample of ordinary words
 * first, and what counts is how far above its own average a query lands. The
 * same is done for the title, and the two are added:
 *
 *   score = (query·image - mean) / spread + (query·title - mean) / spread
 *
 * which is `query·vector - bias` once the terms are gathered. The search then
 * multiplies once per drawing and knows nothing of any of this.
 */
export function calibrate(
  image: Float32Array,
  title: Float32Array,
  words: Float32Array,
): SpriteVector {
  const seen = against(image, words);
  const named = against(title, words);

  return {
    vector: image.map(
      (value, index) =>
        value / seen.spread + (title[index] ?? 0) / named.spread,
    ),
    bias: seen.mean / seen.spread + named.mean / named.spread,
  };
}
