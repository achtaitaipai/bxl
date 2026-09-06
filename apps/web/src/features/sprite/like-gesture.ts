import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * How long a tap is held before it is taken for a single one.
 *
 * The whole cost of the gesture, and it is paid on every tile a reader opens —
 * so it is short, and shorter than a system double-click threshold (500ms) or
 * an iOS double-tap (~300ms). What makes it affordable is that it is not spent
 * waiting: a `Link` with `preload: 'intent'` starts the route's loader on
 * `touchstart` and on hover, so by the time this window closes the request for
 * `/s/$slug` has been in flight for the whole of it. What is deferred is the
 * paint, not the fetch, and on a page whose loader is awaited that is usually
 * time the reader was going to spend anyway.
 */
export const DOUBLE_TAP_MS = 250;

type LikeGestureOptions = {
  likedByMe: boolean;
  /**
   * The vote itself, from `useLikeVote` — handed in rather than opened here.
   *
   * Which is what lets a surface carrying both a gesture and a button run them
   * through one vote: on the fiche the drawing and the heart beneath it are the
   * same verb, so they share an in-flight state and a failure, and pressing one
   * while the other is still going is refused by whoever owns them. Two votes
   * on one sprite would agree about the server and about nothing else.
   */
  vote: (liked: boolean) => void;
  /**
   * Off for a sprite nobody may vote on — a draft, or one a moderator has taken
   * down. The server answers a like on either with `NOT_FOUND`, so offering the
   * gesture there would only be a way to produce an error.
   *
   * A single tap still does what it always did: this switches the *counting*
   * off, not the surface.
   */
  enabled: boolean;
  /**
   * What a tap turns out to be when no second one follows.
   *
   * This is what lets one hook serve both surfaces. On a tile the gesture is
   * competing with a link, and this is the navigation the click was suppressed
   * for; on the fiche there is nothing to defer and nothing is passed.
   */
  onSingleTap?: () => void;
};

/**
 * Double-tap to like, the way a photograph is liked everywhere else.
 *
 * It exists because the alternative is chrome. The like used to be reachable
 * from one screen — the fiche — so voting from a feed meant opening a drawing,
 * pressing a heart and coming back; and the way to fix that without a gesture
 * is a button on every cell, which is the one thing the grid is designed not to
 * have. A gesture costs the cell nothing and readers already have it.
 *
 * ## It toggles, and only one direction bursts
 *
 * The gesture is the whole vote in both directions: a double-tap on something
 * already liked takes the vote back. Which is the one place this parts company
 * with the photograph feeds it borrows from, and deliberately — a cell offers
 * no other control, so a gesture that only ever added would leave a reader who
 * voted by accident nothing to do about it but open the drawing and find the
 * button.
 *
 * What is not symmetrical is the burst. It is a celebration, and there is
 * nothing to celebrate about taking a vote back; on the way out the mark
 * leaving the corner is the answer, and it is there before the request is. So
 * the heart is thrown on the way in only.
 *
 * ## What comes back
 *
 * `burst` is a counter rather than a flag, so a second gesture restarts an
 * animation still running — remounted on its own value by the caller.
 *
 * Nothing about the vote's own state comes back from here — whether it is in
 * flight, whether it failed — because whoever owns the vote already has it, and
 * on the fiche that is a button standing right underneath with the room to say
 * so.
 */
export function useLikeGesture({
  likedByMe,
  vote,
  enabled,
  onSingleTap,
}: LikeGestureOptions) {
  const [burst, setBurst] = useState(0);
  const pending = useRef<ReturnType<typeof setTimeout>>(undefined);

  // A cell scrolled out of an infinite feed is unmounted mid-window often
  // enough to matter, and a timer that fires afterwards navigates a reader who
  // has moved on.
  useEffect(
    () => () => {
      clearTimeout(pending.current);
    },
    [],
  );

  const tap = useCallback(() => {
    if (!enabled) {
      onSingleTap?.();
      return;
    }

    if (pending.current !== undefined) {
      clearTimeout(pending.current);
      pending.current = undefined;
      // The burst on the way in only — see the note above.
      if (!likedByMe) setBurst((count) => count + 1);
      vote(!likedByMe);
      return;
    }

    pending.current = setTimeout(() => {
      pending.current = undefined;
      onSingleTap?.();
    }, DOUBLE_TAP_MS);
  }, [enabled, likedByMe, onSingleTap, vote]);

  const endBurst = useCallback(() => setBurst(0), []);

  return { tap, burst, endBurst };
}
