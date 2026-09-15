import { useEffect, useRef, useState } from 'react';

import { FieldAction, type FieldActionProps } from '#components/field';
import { DiceIcon, type DieFace } from '#components/icons';

/**
 * How many faces the die shows on its way to the one it lands on, and how long
 * each of them holds. Short: the roll is the answer to a press, and whatever
 * somebody asked for should not keep them waiting. Three is the fewest that
 * reads as a throw rather than as a swap.
 */
const TUMBLE_FRAMES = 3;
const FRAME_MS = 70;

export type DiceButtonProps = Omit<FieldActionProps, 'children' | 'onClick'> & {
  /**
   * What a roll draws — called as the die lands rather than on the press, so
   * that what it puts in the field arrives with the face that chose it.
   */
  onRoll: () => void;
};

/**
 * A `FieldAction` that fills its field in at random, and says so by rolling.
 *
 * The press is a throw: the die tumbles through a few faces — frames, with
 * nothing between them, the way a sprite changes rather than the way a picture
 * dissolves — and hops as it lands (`die-hop` in `styles.css`). Every landing
 * is on a face other than the one that was up, so a press never looks like one
 * that did nothing.
 *
 * A reader who asked for less motion gets the landing alone: a new face, and
 * `onRoll`, at once. The query is read at each press rather than once, for the
 * reason `FaceReel` in `apps/web` listens to it: on the systems where it is a
 * toggle, somebody reaching for it means now.
 *
 * What is drawn is the caller's — this knows nothing of names or titles, only
 * of when to ask for one.
 */
export function DiceButton({ onRoll, ...props }: DiceButtonProps) {
  const [face, setFace] = useState<DieFace>(5);
  // Counts the throws, to remount the glyph and with it restart the hop: a CSS
  // animation does not play again for a class the element already has.
  const [throws, setThrows] = useState(0);
  const timer = useRef<number | undefined>(undefined);

  // A dialog closed mid-roll takes the button with it, and the frames left
  // must not fire into a component that is gone.
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const roll = () => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let framesLeft = still ? 0 : TUMBLE_FRAMES;
    let current = face;

    // A press mid-roll throws again rather than being ignored: the die is
    // still in the air, and picking it up is what a second press means.
    window.clearTimeout(timer.current);
    setThrows((count) => count + 1);

    const frame = () => {
      current = otherFace(current);
      setFace(current);

      if (framesLeft > 0) {
        framesLeft -= 1;
        timer.current = window.setTimeout(frame, FRAME_MS);
        return;
      }

      onRoll();
    };

    frame();
  };

  return (
    <FieldAction {...props} onClick={roll}>
      <DiceIcon
        key={throws}
        face={face}
        className={throws > 0 ? 'size-4.5 die-hop' : 'size-4.5'}
      />
    </FieldAction>
  );
}

/**
 * Any face but the one that is up: a roll that lands where it started reads as
 * a press that did nothing.
 */
function otherFace(face: DieFace): DieFace {
  const next = 1 + Math.floor(Math.random() * 5);

  return (next >= face ? next + 1 : next) as DieFace;
}
