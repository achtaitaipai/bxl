import { useEffect, useLayoutEffect, useRef } from 'react';

/** Never hidden this close to the top: the header must not vanish with the
 *  page's first screen still showing. Roughly the chrome's own height. */
const NEAR_TOP = 160;
/** Pixels travelled downwards, in one uninterrupted run, before hiding. */
const HIDE_AFTER = 48;
/** And upwards before revealing — smaller, because reaching for the way out
 *  should not take as much as getting it out of the way. */
const SHOW_AFTER = 24;
/** How long a wheel or a finger keeps saying which way the reader meant to go. */
const INTENT_TTL = 500;
/** How long after a change of layout the scroll it causes is not a gesture. */
const LAYOUT_TTL = 300;

/** Until when the scroll moves because the page changed shape — see below. */
let layoutUntil = 0;

/**
 * Says that the page is about to change shape under the reader, and that the
 * scroll this moves is not them going anywhere.
 *
 * The browser keeps what is on screen where it was when the layout above it
 * changes — scroll anchoring — and it does so by moving the scroll position. A
 * grid that loses a column grows rows above the reader, and the page scrolls
 * down by as much; one that gains a column scrolls up, which this hook would
 * otherwise read as turning round and bring the header back for. Called by
 * whoever changes the layout, just before: the feed's sidebar, folding.
 */
export function holdChromeThroughLayout() {
  layoutUntil = performance.now() + LAYOUT_TTL;
}

/**
 * Slides the top chrome — the header, and the toolbar the home stacks under it —
 * out of the way while the reader goes down the page, and brings it back the
 * moment they turn round.
 *
 * The state is an attribute on <html> rather than a returned boolean, for the
 * same reason `SpriteGrid` writes `data-snap` there: the scroller is the
 * document, the two bars that move live in different trees — `app/components`
 * and the home route — and neither should have to be handed the other's state.
 * One listener writes, CSS reads. See `src/styles.css`.
 *
 * Direction is taken from a run of scrolling rather than from each event, and
 * `resetKey` — the pathname — brings the chrome back on every new screen.
 */
export function useAutoHideChrome(resetKey: string) {
  // Where the last sample was, and how far the run has gone — a ref rather than
  // two locals of the effect below, which is mounted once for the whole session:
  // the new screen has to start from a standstill, and that is the other effect.
  //
  // `run` is signed, and reset on every change of direction: what matters is how
  // far this one has gone, not where the page started.
  const scroll = useRef({ lastY: 0, run: 0 });

  useEffect(() => {
    const html = document.documentElement;
    const show = () => html.removeAttribute('data-chrome-hidden');
    const hide = () => html.setAttribute('data-chrome-hidden', '');

    scroll.current.lastY = window.scrollY;
    // Which way the reader last asked to go, and when — a wheel notch or a
    // finger, never the scroll events themselves.
    let intent = 0;
    let intentAt = 0;
    let lastTouchY = 0;
    let ticking = false;

    const measure = () => {
      const y = window.scrollY;
      const delta = y - scroll.current.lastY;
      scroll.current.lastY = y;
      if (delta === 0) return;

      // The page moved under the reader rather than the reader down the page:
      // taken as the new standstill, neither way.
      if (performance.now() < layoutUntil) {
        scroll.current.run = 0;
        return;
      }

      // A jump taller than the screen is a restored offset or an anchor, not a
      // gesture — arrive with the chrome showing and start the run over.
      if (Math.abs(delta) > window.innerHeight) {
        scroll.current.run = 0;
        show();
        return;
      }

      const run =
        Math.sign(delta) === Math.sign(scroll.current.run)
          ? scroll.current.run + delta
          : delta;
      scroll.current.run = run;

      if (y <= NEAR_TOP) {
        show();
      } else if (run >= HIDE_AFTER) {
        hide();
      } else if (run <= -SHOW_AFTER) {
        // The home's grid snaps at its last step, and a snap correction after a
        // downward fling arrives as scrolling upwards. Only what the reader
        // asked for reveals
        // the chrome; with no recent gesture at all — a keyboard, the scrollbar
        // — there is nothing to doubt.
        const snapback =
          intent > 0 && performance.now() - intentAt < INTENT_TTL;
        if (!snapback) show();
      }
    };

    // One reading per frame: scroll fires far more often than the page paints.
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        measure();
      });
    };

    const remember = (direction: number) => {
      if (direction === 0) return;
      intent = direction;
      intentAt = performance.now();
    };

    const onWheel = (event: WheelEvent) => remember(Math.sign(event.deltaY));

    const onTouchStart = (event: TouchEvent) => {
      lastTouchY = event.touches[0]?.clientY ?? 0;
    };

    // A finger going up drags the page down, hence the subtraction in that
    // order.
    const onTouchMove = (event: TouchEvent) => {
      const touchY = event.touches[0]?.clientY;
      if (touchY === undefined) return;
      remember(Math.sign(lastTouchY - touchY));
      lastTouchY = touchY;
    };

    // Tabbing into a bar that is off screen would leave the focus ring nowhere
    // to be seen. Both bars carry `data-app-chrome`, and either one reveals the
    // pair — they travel together, and half of it showing is a gap.
    const onFocusIn = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return;
      if (!event.target.closest('[data-app-chrome]')) return;
      scroll.current.run = 0;
      show();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('focusin', onFocusIn);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('focusin', onFocusIn);
      show();
    };
  }, []);

  // A new screen starts with its chrome showing, whatever the last one left
  // behind — and from a standstill, which is the run: the listener above is
  // mounted once for the whole session, so a screen left halfway through a long
  // downward run would otherwise hide its chrome on the first pixel of the next
  // one. `lastY` goes with it, or the delta measured against the page just left
  // would count as this page's first gesture.
  //
  // Showing, not on its way to showing: the bars carry a transition, so simply
  // dropping the attribute would ease them back down over the page that has
  // just opened. `data-chrome-still` takes the transition off, measuring the
  // document makes the browser settle both changes then and there — the value
  // is thrown away, the reflow it forces is the point — and putting it back
  // leaves every later move sliding as before. Before the paint
  // rather than after — an effect that runs late shows the frame this exists to
  // prevent, the same reason `SpriteGrid` sets `data-snap` in a layout effect.
  useLayoutEffect(() => {
    scroll.current.run = 0;
    scroll.current.lastY = window.scrollY;

    const html = document.documentElement;
    if (!html.hasAttribute('data-chrome-hidden')) return;

    html.setAttribute('data-chrome-still', '');
    html.removeAttribute('data-chrome-hidden');
    html.getBoundingClientRect();
    html.removeAttribute('data-chrome-still');
  }, [resetKey]);
}
