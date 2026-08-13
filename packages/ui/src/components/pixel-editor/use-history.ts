import { useRef, useState } from 'react';

/**
 * Undoing, over a value someone else owns.
 *
 * The hook sits *above* the controlled/uncontrolled pair rather than beside it:
 * it never holds the value, only the values it used to be, and every write goes
 * out through the `setValue` it was handed. That is what lets an editor whose
 * value lives in a form still have a past of its own.
 *
 * The granularity is the gesture, not the write. A drag across ten pixels is
 * one thing the author did and must be one thing they can take back, but the
 * value still has to move on every one of those pixels or the artboard would
 * lag the finger. So a gesture is bracketed — `open` before it, `seal` after —
 * and the writes in between go through `amend`, which changes the value and
 * leaves the past alone. A change with no gesture around it is a `commit`.
 */

/**
 * Beyond this the oldest step falls off. Sixty-four bytes a step, so this is
 * not about memory: it is about undo staying something an author can hold in
 * their head rather than an unbounded rewind of the session.
 */
const HISTORY_LIMIT = 50;

type History<T> = {
  past: readonly T[];
  future: readonly T[];
};

const EMPTY: History<never> = { past: [], future: [] };

export function useHistory<T>(value: T, setValue: (next: T) => void) {
  const [history, setHistory] = useState<History<T>>(EMPTY);
  /*
   * The last value this hook itself produced.
   *
   * Anything else arriving in `value` came from outside — a form reset, another
   * drawing loaded into the same editor — and the past was built on something
   * that is no longer there, so undoing would step sideways into a stranger's
   * work. React's own answer to "adjust state when a prop changes": compare
   * during the render and set before returning.
   */
  const [seen, setSeen] = useState(value);
  /**
   * The same value again, in a ref.
   *
   * Every change here is written as a function of the value in hand rather than
   * of the one a render closed over, and this is what "in hand" means: several
   * pointer moves can be handled before any of them has re-rendered, and each
   * has to see what the one before it wrote. The state above cannot answer
   * that — it is a render old.
   */
  const latest = useRef(value);
  /** What the open gesture started from, or `null` between gestures. */
  const opened = useRef<T | null>(null);

  if (value !== seen) {
    setSeen(value);
    setHistory(EMPTY);
    latest.current = value;
    // A gesture cannot outlive the drawing it started on.
    opened.current = null;
  }

  const write = (next: T) => {
    latest.current = next;
    setSeen(next);
    setValue(next);
  };

  const push = (previous: T) => {
    setHistory((current) => ({
      // Redoing is only ever the reverse of undoing: the moment the author
      // draws again, the branch they had stepped back from is gone. Keeping it
      // would mean a redo that undoes.
      future: [],
      past: [...current.past, previous].slice(-HISTORY_LIMIT),
    }));
  };

  return {
    /**
     * The value in hand, which is the one every change below is computed from
     * — and, while a gesture is running, a render ahead of the `value` this
     * hook was called with.
     *
     * For the caller that has to *hold on to* the value rather than transform
     * it: the move tool measures its whole drag from the drawing the press
     * landed on, and reading that off the render would be reading the frame
     * before the press.
     */
    current: () => latest.current,

    /** A change that stands on its own: clear, a transform, a nudge. */
    commit: (change: (value: T) => T) => {
      const previous = latest.current;
      const next = change(previous);

      // The identity the transforms return when they changed nothing: no step,
      // no render, and no `onValueChange` for a drawing that stayed put.
      if (next === previous) return;

      push(previous);
      write(next);
    },

    /** Opens a gesture. What it starts from is what `seal` will push. */
    open: () => {
      opened.current = latest.current;
    },

    /** A change inside the open gesture — the value moves, the past does not. */
    amend: (change: (value: T) => T) => {
      const next = change(latest.current);

      if (next === latest.current) return;

      write(next);
    },

    /**
     * Closes the gesture, and only then is it worth a step. Nothing is pushed
     * when the value came back to where it started: a stroke retracing pixels
     * that were already the right colour is not something to undo.
     */
    seal: () => {
      const previous = opened.current;

      opened.current = null;

      if (previous === null || previous === latest.current) return;

      push(previous);
    },

    undo: () => {
      const previous = history.past.at(-1);

      if (previous === undefined) return;

      setHistory({
        past: history.past.slice(0, -1),
        future: [latest.current, ...history.future],
      });
      write(previous);
    },

    redo: () => {
      const [next, ...rest] = history.future;

      if (next === undefined) return;

      setHistory({ past: [...history.past, latest.current], future: rest });
      write(next);
    },

    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
