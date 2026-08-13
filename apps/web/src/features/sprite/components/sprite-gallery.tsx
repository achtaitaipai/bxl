import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { SpriteListItem } from '@repo/api';
import { Button, SpriteView } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useInfiniteScroll } from '#/hooks/use-infinite-scroll';
import { SpriteWork } from '#/features/sprite/components/sprite-work';
import { apiErrorMessage } from '#/utils/api-error';

type SpriteGalleryProps = {
  sprites: SpriteListItem[];
  /** Read by the shell and handed down: the like button gates on it. */
  isSignedIn: boolean;
  isPending: boolean;
  /** The query's failure, worded here — see the same prop on `SpriteList`. */
  error?: unknown;
  emptyMessage: string;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  /** Ignored result: see the same prop on `useInfiniteScroll`. */
  fetchNextPage: () => void | Promise<unknown>;
};

/**
 * The feed as a gallery: one sprite per screen, snapped, with an index of every
 * sprite loaded so far pinned to the side.
 *
 * The document is the scroller rather than a box inside the page — that is what
 * lets `useInfiniteScroll` observe against the viewport like everywhere else,
 * and what keeps the browser's own scroll restoration working. The snapping is
 * a property of that scroller, so it is switched on through an attribute on
 * `<html>` for as long as this component is mounted; the rules live in
 * `styles.css`.
 */
export function SpriteGallery({
  sprites,
  isSignedIn,
  isPending,
  error,
  emptyMessage,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: SpriteGalleryProps) {
  const { t } = useTranslations();
  const [observed, setObserved] = useState(0);
  const works = useRef<(HTMLElement | null)[]>([]);
  const sentinelRef = useInfiniteScroll({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  });

  // Before the paint, not after: `--app-toolbar` is nil until the attribute is
  // there, and an effect that runs late shows one frame of collapsed toolbar
  // and over-tall sections.
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-gallery', '');
    return () => document.documentElement.removeAttribute('data-gallery');
  }, []);

  // A filter swapping the list out leaves the observed index pointing past the
  // end of the new one. It is corrected on the observer's next callback, but
  // the render in between must not count « 07 / 3 ».
  const current = Math.min(observed, Math.max(sprites.length - 1, 0));

  // The list of sections, as the identity of what is being observed: a page
  // appended lengthens it, and a new filter replaces it — possibly with one of
  // the same length, which is why the count alone is not the dependency.
  const signature = sprites.map((sprite) => sprite.id).join();

  // Which sprite is on screen — read from the sections themselves rather than
  // from the scroll position, so it stays right whatever moved the page: the
  // wheel, a keystroke, the index, or a restored scroll offset.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = works.current.indexOf(entry.target as HTMLElement);
          if (index >= 0) setObserved(index);
        }
      },
      // A band across the middle of the viewport rather than a share of the
      // section: the sections are a minimum height, not a fixed one, and one
      // grown taller than the screen never shows enough of itself to cross a
      // ratio threshold — the index would simply stop following.
      { rootMargin: '-49% 0px -49% 0px' },
    );

    for (const work of works.current) if (work) observer.observe(work);
    return () => observer.disconnect();
  }, [signature]);

  const goTo = useCallback((index: number) => {
    works.current[index]?.scrollIntoView({ block: 'start' });
  }, []);

  // The arrows move by a whole sprite, like the wheel does. Ignored while the
  // focus is on a control, where they mean what that control says they mean.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const step =
        event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      // Nothing to step through — on the loading or empty screen, swallowing
      // the arrows would leave the page with no keyboard scrolling at all.
      if (sprites.length === 0) return;
      if (
        event.target instanceof Element &&
        event.target.closest('a, button, input, select, textarea')
      ) {
        return;
      }

      event.preventDefault();
      // Bounded by the sprites, not by `works`: React nulls a ref on unmount
      // but never shortens the array, so a shorter filter leaves stale slots
      // past the end.
      goTo(Math.max(0, Math.min(current + step, sprites.length - 1)));
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, goTo, sprites.length]);

  const errorMessage = error ? apiErrorMessage(t, error) : undefined;

  if (isPending) {
    return <Screen>{t('common.loading')}</Screen>;
  }

  // Only when nothing is on screen does the error get to be the whole answer;
  // past the first page it is reported at the foot, below.
  if (sprites.length === 0) {
    return errorMessage ? (
      <Screen alert>{t('sprite.list.error', { message: errorMessage })}</Screen>
    ) : (
      <Screen>{emptyMessage}</Screen>
    );
  }

  return (
    <>
      {sprites.map((sprite, index) => (
        <div
          key={sprite.id}
          ref={(node) => {
            works.current[index] = node;
          }}
        >
          <SpriteWork sprite={sprite} isSignedIn={isSignedIn} />
        </div>
      ))}

      {/* Watched by the observer, and unmounted while the last fetch is in
          error — see the same note on `SpriteList`. */}
      {!errorMessage && <div ref={sentinelRef} aria-hidden className="h-px" />}

      {errorMessage && (
        // A screen of its own, and a snap position with it: under `mandatory`
        // the scroller has to come to rest on one, so anything trailing the
        // last sprite is scrolled back off — and the retry below is the only
        // way out of a failed page.
        <div className="flex min-h-[calc(100dvh-var(--app-chrome))] snap-start flex-col items-center justify-center gap-3 px-6">
          <p role="alert" className="text-body text-destructive">
            {t('sprite.list.moreError', { message: errorMessage })}
          </p>
          <Button variant="outline" onClick={() => void fetchNextPage()}>
            {t('common.retry')}
          </Button>
        </div>
      )}

      <GalleryIndex sprites={sprites} current={current} onSelect={goTo} />

      {/* The gesture is only unknown on the first screen. */}
      {current === 0 && (
        <p className="pointer-events-none fixed bottom-4 left-6 z-20 hidden font-mono text-label tracking-[0.16em] text-muted-foreground uppercase md:block">
          {t('home.hint')}
        </p>
      )}
    </>
  );
}

/** Every sprite loaded so far, as a column of thumbnails — and where you are. */
function GalleryIndex({
  sprites,
  current,
  onSelect,
}: {
  sprites: SpriteListItem[];
  current: number;
  onSelect: (index: number) => void;
}) {
  const { t } = useTranslations();
  const currentRef = useRef<HTMLButtonElement>(null);

  // The column is taller than its box past a page or two, so it follows.
  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  return (
    <nav
      // Not `home.title`, which the page's own heading already carries: two
      // landmarks under the same name are two things to tell apart by guess.
      aria-label={t('home.indexLabel')}
      // Centred in what the pinned chrome leaves rather than in the viewport:
      // `top`/`bottom` bound the band and `my-auto` centres inside it, so a
      // toolbar that grows a second line pushes the column down instead of
      // sliding its first thumbnails underneath.
      //
      // Scrolls once the feed is longer than the column, without a bar of its
      // own: it is an index, and a scrollbar beside the page's own reads as one.
      className="fixed top-[var(--app-chrome)] right-2.5 bottom-0 z-20 my-auto flex h-fit max-h-[68dvh] flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none] md:right-5 [&::-webkit-scrollbar]:hidden"
    >
      <p className="pb-1 font-mono text-[0.6rem] tracking-[0.14em] text-muted-foreground tabular-nums">
        {/* The total is what is loaded, not what exists: the feed is paginated,
            and the column grows as the reader goes down. */}
        {t('home.counter', {
          index: String(current + 1).padStart(2, '0'),
          total: String(sprites.length),
        })}
      </p>

      {sprites.map((sprite, index) => (
        <button
          key={sprite.id}
          ref={index === current ? currentRef : undefined}
          type="button"
          aria-label={sprite.title}
          aria-current={index === current ? 'true' : undefined}
          onClick={() => onSelect(index)}
          // Same size whatever is current — only the frame moves, so the
          // column does not reflow under the pointer as the page scrolls.
          className={`size-5 shrink-0 cursor-pointer border bg-surface p-px transition-opacity md:size-7 ${
            index === current
              ? 'border-accent opacity-100'
              : 'border-border opacity-70 hover:opacity-100'
          }`}
        >
          <SpriteView value={sprite.pixels} label="" />
        </button>
      ))}
    </nav>
  );
}

/** Loading, empty and first-page error all take the screen the gallery would. */
function Screen({ children, alert }: { children: string; alert?: boolean }) {
  return (
    <div className="flex min-h-[calc(100dvh-var(--app-chrome))] items-center px-6 md:px-12">
      <p
        role={alert ? 'alert' : undefined}
        className={
          alert
            ? 'text-body text-destructive'
            : 'text-body text-muted-foreground'
        }
      >
        {children}
      </p>
    </div>
  );
}
