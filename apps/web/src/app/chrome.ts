/**
 * What the two bars pinned to the top of the page — the header, and the toolbar
 * the home stacks under it — have in common: they step aside while the reader
 * goes down, and they do it together.
 *
 * Written once rather than copied, because that togetherness is the whole point
 * and nothing would catch it drifting: the two live in different trees, and a
 * duration or an easing changed on one of them opens a gap between their edges
 * halfway through the slide — on screen only, for the length of a transition.
 *
 * They travel `--app-chrome`, the height of the strip, rather than each their
 * own: equal distances are what keep the two edges together. The header
 * overshoots into ground already off screen, and on every other route — where it
 * is the whole of the chrome — it simply overshoots.
 *
 * A transform rather than a `top`, so the height each bar occupies is the same
 * whether it is showing or not, and the screens that measure themselves against
 * `--app-header` keep their footing.
 *
 * The `chrome-hidden` variant reads the attribute `useAutoHideChrome` writes on
 * <html>; see `src/styles.css`. Its companion `data-app-chrome` goes on each bar
 * rather than here — the hook reads it back to bring the pair out of hiding when
 * the keyboard lands in either one.
 */
export const CHROME_BAR_CLASS =
  'transition-transform duration-200 ease-out motion-reduce:transition-none chrome-hidden:-translate-y-[var(--app-chrome)]';
