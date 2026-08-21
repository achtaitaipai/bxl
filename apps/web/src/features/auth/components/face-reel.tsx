import { useEffect, useState } from 'react';
import { AvatarView } from '@repo/ui';
import { randomAvatarSeed } from '@repo/contract/profile';

/**
 * How long one face holds before the next is drawn.
 *
 * Slow enough to be a picture rather than a flicker, quick enough that somebody
 * reading the two buttons beside it sees more than one. There is no transition
 * between them: these are sprites, and a drawing that dissolves into another is
 * a drawing with a frame nobody drew.
 */
const HOLD_MS = 1800;

/**
 * The faces an account could be given, one after another.
 *
 * On this site somebody's face is a drawing — `spriteFromSeed` mints one for
 * every account at sign-up, and it is what the byline under their first sprite
 * carries. That is the single most surprising thing about opening an account
 * here, and the sign-in page had no way of saying it. This says it without a
 * sentence.
 *
 * Nothing is chosen here and nothing is kept: the seeds are drawn in the
 * browser, for a picture, while no account exists. The real one is minted by
 * the server once, in `createProfile`, and never redrawn — there is no « another
 * one please » anywhere on the site and this is not one. See `AVATAR_SEED_MAX`
 * in `@repo/contract/profile`.
 *
 * A reader who asked for less motion gets the face that is up and keeps it. The
 * picture still makes its point standing still, which is the test for whether an
 * animation may be dropped rather than replaced. The query is listened to rather
 * than read once: on the systems where that setting is a toggle rather than a
 * preference set years ago, somebody reaching for it is asking about the thing
 * currently moving on their screen.
 */
export function FaceReel() {
  const [seed, setSeed] = useState(randomAvatarSeed);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number | undefined;

    const sync = () => {
      window.clearInterval(timer);
      if (motion.matches) return;

      timer = window.setInterval(() => setSeed(randomAvatarSeed()), HOLD_MS);
    };

    sync();
    motion.addEventListener('change', sync);

    return () => {
      window.clearInterval(timer);
      motion.removeEventListener('change', sync);
    };
  }, []);

  return (
    // Decorative: the caption under the frame is what says out loud what this
    // is, and a screen reader has no use for a drawing of nobody.
    <AvatarView pixels={null} seed={seed} label="" className="w-full" />
  );
}
