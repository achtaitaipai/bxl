import { env } from '@repo/env/server';
import { logger } from '@repo/logger';

/**
 * `apps/search`, as this package calls it.
 *
 * Everything here may answer `null`, and that is the contract: the service is an
 * improvement on the search, never a condition of it. It runs on what memory the
 * machine has left, it is the first thing to be killed when there is none, and
 * the gallery has to be searchable all the same.
 */

/** A reader is typing: past this they are better served by titles alone. */
const QUERY_TIMEOUT_MS = 2_000;
/** Nobody is waiting: longer than the service gives its own worker. */
const SPRITES_TIMEOUT_MS = 6 * 60_000;

export type Understood = {
  /** Which model wrote the vector, and so which stored ones it compares to. */
  model: string;
  /** The query once its spelling was corrected — the query itself when it was not. */
  used: string;
  /** Whether every word of it is in the dictionary. */
  known: boolean;
  vector: Float32Array;
};

async function call<T>(
  path: string,
  timeout: number,
  body?: unknown,
): Promise<T> {
  const response = await fetch(new URL(path, env.SEARCH_SERVICE_URL), {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });

  if (!response.ok) {
    throw new Error(`The search service answered ${response.status}.`);
  }

  return (await response.json()) as T;
}

/** Floats out of raw bytes, copied so that they start where floats must. */
export function toFloats(bytes: Buffer): Float32Array {
  return new Float32Array(Uint8Array.from(bytes).buffer);
}

export async function understandQuery(input: {
  q: string;
  exact: boolean;
  titleWords: string[];
}): Promise<Understood | null> {
  if (!env.SEARCH_SERVICE_URL) return null;

  try {
    const answer = await call<Omit<Understood, 'vector'> & { vector: string }>(
      '/query',
      QUERY_TIMEOUT_MS,
      input,
    );

    return {
      ...answer,
      vector: toFloats(Buffer.from(answer.vector, 'base64')),
    };
  } catch (error) {
    logger.warn({ err: error }, 'search service unavailable, titles only');
    return null;
  }
}

/** The model in service. Throws when there is none to ask. */
export async function searchModel(): Promise<string> {
  const { model } = await call<{ model: string }>('/health', QUERY_TIMEOUT_MS);

  return model;
}

type Calibrated<T> = { vector: T; bias: number };

/** What a sprite was read into, a drawing and a title being read apart. */
export type SpriteReading<T = Buffer> = {
  drawing: Calibrated<T>;
  title: Calibrated<T>;
};

const unpack = ({ vector, bias }: Calibrated<string>) => ({
  vector: Buffer.from(vector, 'base64'),
  bias,
});

/** One reading per sprite, in the order they were given. Throws on failure. */
export async function readSprites(
  sprites: { pixels: string; title: string }[],
): Promise<{ model: string; vectors: SpriteReading[] }> {
  const { model, vectors } = await call<{
    model: string;
    vectors: SpriteReading<string>[];
  }>('/sprites', SPRITES_TIMEOUT_MS, { sprites });

  if (vectors.length !== sprites.length) {
    throw new Error('The search service answered fewer vectors than sprites.');
  }

  return {
    model,
    vectors: vectors.map(({ drawing, title }) => ({
      drawing: unpack(drawing),
      title: unpack(title),
    })),
  };
}
