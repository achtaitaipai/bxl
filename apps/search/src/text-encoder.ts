import { openSync, readSync } from 'node:fs';
import { InferenceSession, Tensor } from 'onnxruntime-node';

import { DIMENSIONS, modelFile, normalize, readFloats } from '#/model';
import { loadTokenizer, TOKEN_COUNT } from '#/tokenizer';

export type TextEncoder = (text: string) => Promise<Float32Array>;

/** One thread: the droplet has one core, and the site is served from it too. */
export const SESSION_OPTIONS: InferenceSession.SessionOptions = {
  intraOpNumThreads: 1,
  interOpNumThreads: 1,
  // Gives the memory of a run back after it rather than keeping it for the next.
  enableCpuMemArena: false,
};

/**
 * Text into a vector.
 *
 * The first layer of this model is a table of 256,000 rows, 200 MB of it, of
 * which a query reads a handful. Exported apart from the rest, it stays on disk
 * and is read one row at a time — which is what lets the whole service fit in
 * what a 1 GB machine has left.
 */
export async function loadTextEncoder(): Promise<TextEncoder> {
  const tokenize = loadTokenizer(modelFile('vocabulary.bin'));
  const scales = readFloats('token-scales.bin');
  const table = openSync(modelFile('tokens.bin'), 'r');
  const session = await InferenceSession.create(
    modelFile('text.onnx'),
    SESSION_OPTIONS,
  );

  return async (text) => {
    const input = new Float32Array(TOKEN_COUNT * DIMENSIONS);
    const row = new Int8Array(DIMENSIONS);

    tokenize(text).forEach((token, position) => {
      readSync(table, row, 0, DIMENSIONS, token * DIMENSIONS);
      const scale = scales[token] ?? 0;
      row.forEach((value, index) => {
        input[position * DIMENSIONS + index] = value * scale;
      });
    });

    const { v } = await session.run({
      e: new Tensor('float32', input, [1, TOKEN_COUNT, DIMENSIONS]),
    });

    return normalize(v?.data as Float32Array);
  };
}
