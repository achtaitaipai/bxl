import { fork } from 'node:child_process';

/** Generous: a full batch takes under a minute on the droplet's one core. */
const TIMEOUT_MS = 5 * 60_000;

/**
 * Drawings into vectors, one short-lived process per batch.
 *
 * A process rather than a second session beside the text one because memory is
 * what this machine lacks, and the runtime does not give back what a session
 * took when it is released — only an exit does. Drawings arrive a few a day, so
 * the second it takes to load the model again is a second nobody waits for.
 */
export function encodeDrawings(drawings: string[]): Promise<Float32Array[]> {
  return new Promise((resolve, reject) => {
    // The same file under two names: TypeScript under `tsx`, bundled in the image.
    const extension = import.meta.url.endsWith('.ts') ? 'ts' : 'mjs';
    const worker = fork(
      new URL(`./image-worker.${extension}`, import.meta.url),
      // The default channel writes JSON, which would spell every number out.
      { serialization: 'advanced', timeout: TIMEOUT_MS },
    );

    worker.once('message', (vectors) => resolve(vectors as Float32Array[]));
    worker.once('error', reject);
    // After an answer this rejects a promise already settled, which is nothing.
    worker.once('exit', (code, signal) =>
      reject(new Error(`The image worker left with ${signal ?? code}.`)),
    );
    worker.send(drawings);
  });
}
