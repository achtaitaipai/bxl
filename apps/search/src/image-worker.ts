import { writeFileSync } from 'node:fs';
import { setPriority } from 'node:os';
import { InferenceSession, Tensor } from 'onnxruntime-node';

import { modelFile, normalize } from '#/model';
import { enlarge, PICTURE_SIZE } from '#/picture';
import { SESSION_OPTIONS } from '#/text-encoder';

/**
 * The half of the model that looks at drawings, in a process of its own — see
 * `image-encoder.ts` for why. Receives one list of drawings, answers with one
 * list of vectors, and is gone.
 */

// Nobody is waiting for this one, and somebody may be waiting for the site.
setPriority(19);
try {
  // Should the machine run out of memory all the same, this is the process to
  // take: the batch is simply asked for again at the next pass.
  writeFileSync('/proc/self/oom_score_adj', '1000');
} catch {
  // Not Linux: a developer's machine, with memory to spare.
}

process.once('message', (drawings: string[]) => {
  void (async () => {
    const session = await InferenceSession.create(
      modelFile('image.onnx'),
      SESSION_OPTIONS,
    );
    const vectors: Float32Array[] = [];

    for (const pixels of drawings) {
      const { v } = await session.run({
        p: new Tensor('float32', enlarge(pixels), [
          1,
          3,
          PICTURE_SIZE,
          PICTURE_SIZE,
        ]),
      });
      vectors.push(normalize(v?.data as Float32Array));
    }

    process.send?.(vectors, () => process.exit(0));
  })();
});
