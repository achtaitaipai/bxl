import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { SEARCH_MAX_LENGTH, spritePixels } from '@repo/contract/sprite';
import { z } from 'zod';

import { calibrate, TITLE_WEIGHT } from '#/calibration';
import { encodeDrawings } from '#/image-encoder';
import {
  hasModel,
  MODEL_DIR,
  modelFile,
  readFloats,
  readModelVersion,
} from '#/model';
import { loadSpelling, type Dictionary } from '#/spelling';
import { loadTextEncoder } from '#/text-encoder';

/**
 * The search's own process: words and drawings in, vectors out.
 *
 * Stateless on purpose. It opens no database and knows no sprite; what it is
 * asked it is handed whole, and what it answers is stored by `@repo/api`. That
 * is what makes it safe to kill: the site searches titles alone until it is back.
 */

const PORT = Number(process.env.SEARCH_PORT ?? 3002);

/** Room for every word of every title, and for a full batch of drawings. */
const BODY_MAX_BYTES = 1_000_000;

/** Past this, a query would be answered long after its reader typed another. */
const QUEUE_MAX = 8;

const queryInput = z.object({
  q: z.string().trim().min(1).max(SEARCH_MAX_LENGTH),
  /** Take the query at its word — the reader refused the correction. */
  exact: z.boolean(),
  /** Every word the gallery's titles use, folded: those are not mistakes. */
  titleWords: z.array(z.string()),
});

const spritesInput = z.object({
  sprites: z
    .array(z.object({ pixels: spritePixels, title: z.string() }))
    .min(1)
    .max(64),
});

class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > BODY_MAX_BYTES) throw new Refusal(413, 'body too large');
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Refusal(400, 'not JSON');
  }
}

/** Base64 of the raw floats: a third of the size of the same numbers in JSON. */
const pack = (vector: Float32Array) =>
  Buffer.from(vector.buffer, vector.byteOffset, vector.byteLength).toString(
    'base64',
  );

async function loadSearch() {
  // The weight is in the name because it is in the vectors: changing it is what
  // makes the API ask for all of them again.
  const model = `${readModelVersion()}/title-${TITLE_WEIGHT}`;
  const words = readFloats('calibration.bin');
  const spell = loadSpelling(
    JSON.parse(readFileSync(modelFile('words.json'), 'utf8')) as Dictionary,
  );
  const encode = await loadTextEncoder();
  // Drawings are read one batch at a time: two workers would be twice the memory.
  let reading = false;

  return {
    model,

    async query(body: unknown) {
      const { q, exact, titleWords } = queryInput.parse(body);
      const { used, known } = spell(q, { exact, titleWords });

      return { model, used, known, vector: pack(await encode(used)) };
    },

    async sprites(body: unknown) {
      const { sprites } = spritesInput.parse(body);
      if (reading) throw new Refusal(503, 'already reading drawings');

      reading = true;
      try {
        const images = await encodeDrawings(
          sprites.map(({ pixels }) => pixels),
        );
        const vectors = [];

        for (const [index, { title }] of sprites.entries()) {
          const image = images[index];
          if (!image) throw new Error('A drawing came back without a vector.');
          const { vector, bias } = calibrate(image, await encode(title), words);
          vectors.push({ vector: pack(vector), bias });
        }

        return { model, vectors };
      } finally {
        reading = false;
      }
    },
  };
}

// Without a model this answers 503 rather than leaving: a container that exits
// is one the daemon starts again, for ever, on a machine with one core.
const search = hasModel() ? await loadSearch() : null;
if (!search) {
  console.warn(
    `No model in ${MODEL_DIR}: the site will search titles alone. See apps/search/README.md.`,
  );
}

let pending = 0;

async function answer(request: IncomingMessage): Promise<unknown> {
  if (!search) throw new Refusal(503, 'no model');

  switch (`${request.method} ${request.url}`) {
    case 'GET /health':
      return { model: search.model };

    case 'POST /query': {
      if (pending >= QUEUE_MAX) throw new Refusal(503, 'too many queries');
      pending += 1;
      try {
        return await search.query(await readBody(request));
      } finally {
        pending -= 1;
      }
    }

    case 'POST /sprites':
      return search.sprites(await readBody(request));

    default:
      throw new Refusal(404, 'not found');
  }
}

const server = createServer((request, response) => {
  const reply = (status: number, body: unknown) => {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  };

  answer(request).then(
    (body) => reply(200, body),
    (error: unknown) => {
      if (error instanceof Refusal) {
        reply(error.status, { error: error.message });
      } else if (error instanceof z.ZodError) {
        reply(400, { error: z.prettifyError(error) });
      } else {
        console.error(error);
        reply(500, { error: 'internal error' });
      }
    },
  );
});

server.listen(PORT, () => {
  console.log(
    `search listening on ${PORT}${search ? `, model ${search.model}` : ''}`,
  );
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
  });
}
