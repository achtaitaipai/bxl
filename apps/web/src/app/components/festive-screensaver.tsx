import { useCallback, useEffect, useRef, useState } from 'react';

import { festiveColors } from '#/app/festive-fall';
import { startSnowfall } from '#/app/festive-snowfall';
import type { Snowfall } from '#/app/festive-snowfall';
import { useIdle } from '#/hooks/use-idle';

/** Long enough that a pause between two scrolls does not set it off. */
const IDLE_MS = 4000;

/**
 * The holiday screensaver: pixels fall once the reader stops, pile up along the
 * bottom for as long as they are away, and give way at their first move.
 *
 * Along the bottom of the window rather than of the page: the feed has no end
 * to reach, so a heap down there would be one nobody ever saw.
 *
 * Two canvases, because some of it passes behind the drawings. The back one is
 * under everything but the body's own background, which is why the shell in
 * `__root.tsx` paints none.
 *
 * It owns its state instead of lifting it into the header, which has no reason
 * to render again when somebody stops moving. `z-20`, no clicks and the shadow
 * for the reasons `FestiveFall` gives — the shadow as a filter here, since the
 * canvas is one element and the heap is to be outlined whole.
 */
export function FestiveScreensaver() {
  const frontRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const snowfallRef = useRef<Snowfall | null>(null);
  const [colors, setColors] = useState<readonly string[] | null>(null);

  const start = useCallback(() => {
    // Asked here and not in CSS: hidden, it would still be computing the fall.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setColors(festiveColors());
  }, []);
  const leave = useCallback(() => snowfallRef.current?.collapse(), []);
  useIdle(IDLE_MS, start, leave);

  useEffect(() => {
    const front = frontRef.current;
    const back = backRef.current;
    if (colors === null || front === null || back === null) return;

    const snowfall = startSnowfall(front, back, colors, () => setColors(null));
    snowfallRef.current = snowfall;

    return () => {
      snowfall.stop();
      snowfallRef.current = null;
    };
  }, [colors]);

  if (colors === null) return null;

  return (
    <>
      <canvas
        ref={backRef}
        aria-hidden
        data-festive-screensaver="back"
        className="pointer-events-none fixed inset-0 -z-10 size-full drop-shadow-sm"
      />
      <canvas
        ref={frontRef}
        aria-hidden
        data-festive-screensaver="front"
        className="pointer-events-none fixed inset-0 z-20 size-full drop-shadow-sm"
      />
    </>
  );
}
