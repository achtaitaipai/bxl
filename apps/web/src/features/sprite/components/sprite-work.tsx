import { Link } from '@tanstack/react-router';
import type { SpriteListItem } from '@repo/api';
import { Button, SpriteView } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { CATEGORY_KEYS } from '#/features/sprite/constants';
import { formatSpriteDate } from '#/features/sprite/format';
import { LikeButton } from '#/features/sprite/components/like-button';

type SpriteWorkProps = {
  sprite: SpriteListItem;
  /** Its rank in the feed, counted from 1 — what the cartel announces. */
  position: number;
  /** Drilled down to the like button — see the note on its own prop. */
  isSignedIn: boolean;
};

/**
 * One sprite, given a whole screen: the cartel on the left, the drawing on the
 * right, at whatever size the viewport allows.
 *
 * A section rather than a card, because the gallery snaps to it — `snap-start`
 * and the height are what make one scroll gesture move exactly one sprite. The
 * height subtracts the pinned chrome so the section is the space actually left
 * under it, and `scroll-padding-top` on the document lines the two up.
 */
export function SpriteWork({ sprite, position, isSignedIn }: SpriteWorkProps) {
  const { t } = useTranslations();

  return (
    // The right padding is the gutter the index occupies: it is fixed to the
    // viewport, so nothing else reserves the room for it. `pl`/`pr` rather than
    // `px`, because the two sides are no longer the same measure.
    <article className="grid min-h-[calc(100dvh-var(--app-chrome))] snap-start items-center gap-7 py-10 pr-14 pl-6 md:grid-cols-2 md:gap-14 md:py-16 md:pr-28 md:pl-12">
      <div className="max-w-[40ch]">
        <p className="font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
          {t('home.eyebrow', {
            index: String(position).padStart(2, '0'),
            category: t(CATEGORY_KEYS[sprite.category]),
          })}
        </p>

        <h2 className="mt-3 font-display text-display tracking-[0.005em] text-balance uppercase">
          {sprite.title}
        </h2>

        <p className="mt-2 text-muted-foreground">
          {t('sprite.card.byline', {
            author: sprite.author.name,
            date: formatSpriteDate(sprite.createdAt),
          })}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-foreground pt-5">
          <LikeButton
            spriteId={sprite.id}
            likeCount={sprite.likeCount}
            likedByMe={sprite.likedByMe}
            isSignedIn={isSignedIn}
            variant="outline"
            // Both gestures of the cartel are the same control, twice: the
            // like button defaults to the feed's compact size, this one sits
            // next to a full-size link.
            size="md"
            labelled
          />
          <Button variant="outline" asChild>
            <Link to="/$slug" params={{ slug: sprite.slug }}>
              {t('home.openSprite')}
            </Link>
          </Button>
        </div>
      </div>

      {/* The plate carries the frame and the margin around the drawing, so the
          sprite's own box stays exactly the square its viewBox describes. Its
          checkerboard is the editor's transparency material, and it earns its
          keep twice here: a white sprite on a white plate is invisible without
          it. */}
      <div className="w-[min(62vw,30dvh)] justify-self-start border border-foreground p-[7%] md:w-[min(44vw,56dvh)] md:justify-self-end">
        <SpriteView value={sprite.pixels} label={sprite.title} checkerboard />
      </div>
    </article>
  );
}
