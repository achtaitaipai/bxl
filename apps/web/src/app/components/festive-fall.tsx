import { useEffect } from 'react';
import type { CSSProperties } from 'react';

import { FESTIVE_FALL_MS } from '#/app/festive-fall';
import type { FestivePixel } from '#/app/festive-fall';

type FestiveFallProps = {
  pixels: FestivePixel[];
  /** Unmounts the fall once it has run. Stable, or the timer restarts. */
  onDone: () => void;
};

/**
 * A few pixels falling down the page, once: what the header's mark sets off
 * over the holidays.
 *
 * Taken down by a timer rather than by `animationend`, for the reason
 * `LikeBurst` is: with less motion asked for, nothing animates and the event
 * never comes.
 *
 * The shadow is the one `SpriteView` gives a drawing, as a box shadow: these are
 * plain squares, and a filter on two dozen moving elements costs more to paint.
 *
 * `z-20` puts it over the page and under the header, so the pixels come out
 * from behind the bar. It never takes a click, and says nothing to a screen
 * reader: there is nothing here to miss.
 */
export function FestiveFall({ pixels, onDone }: FestiveFallProps) {
  useEffect(() => {
    const id = setTimeout(onDone, FESTIVE_FALL_MS);
    return () => clearTimeout(id);
  }, [onDone]);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
    >
      {pixels.map((pixel, index) => (
        <span
          key={index}
          className="festive-fall absolute bottom-full shadow-[0_1px_2px_rgb(0_0_0/0.15)]"
          style={
            {
              left: `${pixel.left}%`,
              width: pixel.size,
              height: pixel.size,
              backgroundColor: pixel.color,
              animationDelay: `${pixel.delay}ms`,
              animationDuration: `${pixel.duration}ms`,
              '--sway': `${pixel.sway}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
