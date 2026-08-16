import { useEffect, useState } from 'react';

/** Long enough to let a word be typed, short enough to feel like typing. */
const DEFAULT_DELAY = 250;

/**
 * The value, once it has stopped changing for `delay` milliseconds.
 *
 * What it buys is one request and one history entry per pause rather than per
 * keystroke — « sailboat » is eight of each otherwise, seven of which the reader
 * never sees the answer to.
 *
 * The timer is cleared on every change, so a value that keeps moving never
 * lands; and it is cleared on unmount too, which is what keeps a component that
 * left the screen mid-word from setting state it no longer has.
 */
export function useDebouncedValue<T>(value: T, delay = DEFAULT_DELAY): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);

    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
