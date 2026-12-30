import { DIMENSIONS } from '#/model';

/** One drawing as the search compares it. See `calibrate`. */
export type SpriteVector = { vector: Float32Array; bias: number };

/**
 * What a title weighs beside its drawing. Half, tried on the real gallery: at
 * par, « france » found the flag of Switzerland before the French one, a title
 * naming any country being closer to it than the right three colours. Much lower,
 * and what the model fails to recognise in 64 squares is no longer made up for.
 */
export const TITLE_WEIGHT = 0.5;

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
 *   score = (query·image - mean) / spread
 *         + (query·title - mean) / spread * TITLE_WEIGHT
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
  const titleScale = TITLE_WEIGHT / named.spread;

  return {
    vector: image.map(
      (value, index) => value / seen.spread + (title[index] ?? 0) * titleScale,
    ),
    bias: seen.mean / seen.spread + named.mean * titleScale,
  };
}
