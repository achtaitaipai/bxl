import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Where the model lives. Around 390 MB, so it is neither in the repository nor
 * in the image: `scripts/export_model.py` produces the folder, and a deployment
 * mounts it. The default is the checkout's own `data/`, beside the database.
 */
export const MODEL_DIR = resolve(
  process.env.SEARCH_MODEL_DIR ??
    join(import.meta.dirname, '../../../data/search-model'),
);

/** The length of every vector this model writes. */
export const DIMENSIONS = 768;

export const modelFile = (name: string) => join(MODEL_DIR, name);

export const hasModel = () => existsSync(modelFile('model.json'));

/**
 * What names the model in a stored vector. Two vectors only compare when the
 * same model wrote both, so a new export carries a new version and the rows
 * written by the old one are computed again.
 */
export function readModelVersion(): string {
  const { version } = JSON.parse(
    readFileSync(modelFile('model.json'), 'utf8'),
  ) as { version: string };

  return version;
}

export function readFloats(name: string): Float32Array {
  const bytes = readFileSync(modelFile(name));

  // Copied out: a file read by Node may start anywhere inside a shared pool,
  // and a Float32Array has to start on a multiple of four.
  return new Float32Array(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
  );
}

/** Every vector is compared by its direction, so all of them have length one. */
export function normalize(vector: Float32Array): Float32Array {
  const length = Math.hypot(...vector);

  return vector.map((value) => value / length);
}
