import { useEffect } from 'react';
import { HeartIcon } from '@repo/ui';

/** As long as `like-burst` runs for in `styles.css`, and no shorter. */
const LIKE_BURST_MS = 700;

type LikeBurstProps = {
  /**
   * Unmounts the overlay once the animation has run — see `useLikeGesture`,
   * whose `endBurst` this is. Stable, or the timer below restarts on every
   * render of the surface underneath.
   */
  onDone: () => void;
};

/**
 * The heart a double-tap throws over a drawing.
 *
 * Mounted for the length of one animation and then taken down, rather than left
 * in place with a class toggled on it: replaying a CSS animation on an element
 * that never left the tree takes a reflow to force, and the caller already has
 * the counter to key this on.
 *
 * Taken down by a timer rather than by `animationend`, which is the obvious
 * choice and the wrong one: there is no animation to end for a reader who asked
 * for less motion, so the event never fires and the heart stays over the drawing
 * for good. The same reason `useLikePop` counts rather than listens.
 *
 * Sized against the drawing rather than in pixels. The same gesture happens on
 * a thumbnail eight of which fit across a phone and on the fiche's full-height
 * square, and one number cannot be right for both — a proportion is. Against
 * *both* of the box's sides, though: the fiche's is as wide as the page and only
 * as tall as what is left under the byline, and a share of the width alone puts
 * a heart there twice the height of the drawing it is celebrating. The
 * `max-h` is what a square honours by narrowing, and it is quietly ignored on
 * the tile, whose box has no height of its own to take a share of — which is
 * right, that one being square already.
 *
 * `pointer-events-none` because it is over the very surface that produced it: a
 * third tap arriving during the animation belongs to the drawing underneath.
 * `aria-hidden` because it says nothing that is not said better by the mark the
 * tile keeps afterwards — this is the flourish, not the answer.
 *
 * The accent, which is the colour the like already speaks in — the filled heart
 * on the button, the mark in the tile's corner. Not white: white is Instagram's
 * answer to a heart thrown over a photograph, and what is under this one is a
 * drawing standing on the page's own pale ground, where a white heart is a hole.
 * The halo is the background colour rather than a shadow, so the outline
 * survives being thrown over a dark sprite.
 */
export function LikeBurst({ onDone }: LikeBurstProps) {
  useEffect(() => {
    const id = setTimeout(onDone, LIKE_BURST_MS);
    return () => clearTimeout(id);
  }, [onDone]);

  return (
    <span
      aria-hidden
      className="like-burst pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <HeartIcon
        filled
        className="aspect-square max-h-[38%] w-[38%] text-accent drop-shadow-[0_0_3px_var(--color-background)]"
      />
    </span>
  );
}
