import { useEffect } from 'react';

/** Everything that says somebody is there, short of moving the pointer. */
const ACTIVITY = [
  'pointerdown',
  'keydown',
  'wheel',
  'touchmove',
  'scroll',
  'resize',
] as const;

/**
 * Calls `onIdle` once nothing has happened for `delay`, and `onActive` at the
 * first sign of life after that. Both have to be stable, or the wait restarts.
 *
 * Callbacks rather than a boolean: what the caller does on the way out is not
 * the reverse of what it does on the way in.
 */
export function useIdle(
  delay: number,
  onIdle: () => void,
  onActive: () => void,
) {
  useEffect(() => {
    let isIdle = false;
    let timer: ReturnType<typeof setTimeout>;
    let position = '';

    const wait = () => {
      clearTimeout(timer);
      // A tab nobody is looking at is not idle, it is away: the wait starts
      // over when it comes back, which `visibilitychange` reports.
      if (document.hidden) return;
      timer = setTimeout(() => {
        isIdle = true;
        onIdle();
      }, delay);
    };

    const wake = () => {
      if (isIdle) {
        isIdle = false;
        onActive();
      }
      wait();
    };

    // Browsers also send a move when the page shifts under a still pointer, so
    // only one that changed place counts.
    const move = (event: PointerEvent) => {
      const next = `${event.clientX},${event.clientY}`;
      if (next === position) return;
      position = next;
      wake();
    };

    // Captured, so a handler that stops propagation cannot hide the reader, and
    // so a scroll inside a panel is heard: that one does not bubble.
    const options = { capture: true, passive: true };
    for (const type of ACTIVITY) window.addEventListener(type, wake, options);
    window.addEventListener('pointermove', move, options);
    document.addEventListener('visibilitychange', wake);
    wait();

    return () => {
      clearTimeout(timer);
      for (const type of ACTIVITY) {
        window.removeEventListener(type, wake, options);
      }
      window.removeEventListener('pointermove', move, options);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [delay, onIdle, onActive]);
}
