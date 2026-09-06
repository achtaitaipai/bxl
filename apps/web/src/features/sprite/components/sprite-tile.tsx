import { Link, useNavigate } from '@tanstack/react-router';
import type { MouseEvent } from 'react';
import type { SpriteListItem } from '@repo/api';
import { cn, HeartIcon, SpriteView } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_DRAFT } from '@repo/contract/sprite';

import { LikeBurst } from '#/features/sprite/components/like-burst';
import { useLikeVote } from '#/features/sprite/api/like-sprite';
import { useLikeGesture } from '#/features/sprite/like-gesture';
import type { BackTo } from '#/hooks/use-back-to';

type SpriteTileProps = {
  sprite: SpriteListItem;
  /**
   * The page this cell is being read on, handed to the fiche as its way back.
   * A prop rather than a hook of its own — see `useBackTo`, which the list above
   * calls once for all of them.
   */
  from?: BackTo;
  /**
   * Opens a session for whoever has none — see the same prop on `LikeButton`,
   * whose contract this is. The route owns it, a feature never reaching into
   * `features/auth` itself.
   *
   * **Its absence is the off switch for the double-tap.** A caller that hands
   * nothing down gets exactly the cell this file used to be: one link, no
   * gesture, no window before a tap navigates. `forks-dialog` is that caller —
   * a dialog listing what a drawing became is a place to follow one of them,
   * not a second feed to vote in.
   */
  ensureSession?: () => Promise<string | null>;
};
/**
 * The answer for a cell nobody handed a session opener.
 *
 * Never actually called — `enabled` is false wherever this stands in — but a
 * hook's input may not be conditional, and a resolved `null` is the one value
 * that would not misbehave if it ever were.
 */
const noSession = () => Promise.resolve(null);

/**
 * One sprite in the grid: the drawing, and the title under it.
 *
 * Nothing else — no byline, no category, no like button. A grid is read by
 * scanning it, and every line added to a cell is a line the eye has to skip past
 * on the way to the next drawing; what a sprite is made of and who made it is
 * what following it opens. The drawing stands on the page's own ground, on its
 * drop shadow rather than in a frame, as it does on the fiche.
 *
 * One link, stretched over the whole cell: the title is what it is named after
 * — a link named twice over is what wrapping the drawing in it too would give
 * a screen reader — and the pseudo-element makes the drawing above it clickable
 * all the same.
 *
 * A drawing its author has set aside is shown here too, on their own profile
 * and nowhere else — the server hands it to nobody else — and it is shown
 * faded: it is one of their drawings, so it belongs in the gallery, but it is
 * not out in the world yet and the cell should not claim it is. Faded rather
 * than badged, so the row still reads as a row of drawings; back to full
 * strength under the cursor and under the focus ring, because a cell being
 * pointed at is a cell being read.
 *
 * A banned drawing is shown the same way, to the only reader who ever sees one:
 * the fade already means « not out in the world », which is as true of a drawing
 * a moderator took down as of one its author has not sent out. No badge and no
 * control, because this cell has neither for anybody — the moderator follows it
 * to its own page, where there is room to say what the gesture costs. The
 * line under the fade is what tells the two apart.
 *
 * ## Voting without a button
 *
 * The cell can be liked, by double-tapping it, and that is the only way it can:
 * a heart on every cell is the line this whole file is written not to add. The
 * gesture has one cost and it is here — a plain tap is held for
 * `DOUBLE_TAP_MS` to see whether a second follows, so the navigation the link
 * would have done at once is done by hand at the end of that window. Three
 * kinds of click are let through untouched, because none of them can be half of
 * a double-tap and every one of them means something else:
 *
 * - **A modified or secondary click** — ⌘, ctrl, ⇧, alt, the middle button. The
 *   router's own handler bails on exactly these and lets the browser open a tab,
 *   which is behaviour this must not take away.
 * - **A keyboard activation**, which arrives as a click with `detail === 0`.
 *   Enter on a focused title navigates on the spot; nobody double-presses Enter
 *   at a heart.
 * - **A click already defaulted-prevented** by something above.
 *
 * What suppresses the navigation for the rest is `preventDefault()` and nothing
 * else: `Link` composes the caller's `onClick` *before* its own, and its own
 * begins by bailing on `defaultPrevented`. So the link stays a link — real
 * `href`, real context menu, real preload on hover and on touch — and it is only
 * the activation that is borrowed.
 *
 * A liked cell then keeps a small mark in the corner of its drawing. It is the
 * one thing here that is state rather than chrome: it appears only on cells the
 * reader has acted on, it is what makes the vote survive the animation that
 * announced it, and for a reader who asked for less motion it is the *only*
 * answer — the burst does not run for them at all. It is also the whole of the
 * answer in the other direction: the gesture toggles, and a double-tap that
 * takes a vote back throws no heart, so what says it worked is the mark leaving
 * the corner.
 */
export function SpriteTile({ sprite, from, ensureSession }: SpriteTileProps) {
  const { t } = useTranslations();
  const navigate = useNavigate();
  const isDraft = sprite.status === SPRITE_DRAFT;
  // Never both at once in practice — a draft is out of every list a moderator
  // reads a banned row in — but the fade is one state and reads as one.
  const isBanned = Boolean(sprite.banned);
  const isHeldBack = isDraft || isBanned;

  const { vote, failure } = useLikeVote({
    spriteId: sprite.id,
    // A cell with no session to open has no gesture either, and `enabled` below
    // is what actually decides it — this is only here to satisfy the type.
    ensureSession: ensureSession ?? noSession,
  });
  const canBeLiked = Boolean(ensureSession) && !isHeldBack;
  const { tap, burst, endBurst } = useLikeGesture({
    likedByMe: sprite.likedByMe,
    vote,
    enabled: canBeLiked,
    onSingleTap: () =>
      void navigate({
        to: '/s/$slug',
        params: { slug: sprite.slug },
        state: { from },
      }),
  });

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      // Nothing to wait for on a cell that cannot be voted on: the link is left
      // to do exactly what it did before there was a gesture, down to the
      // transition it opens the next page with.
      !canBeLiked ||
      event.defaultPrevented ||
      event.button !== 0 ||
      // A keyboard activation, which is not a tap and has no second half.
      event.detail === 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();
    tap();
  };

  return (
    <article
      className={cn(
        // `select-none` so the second click of a double-tap does not select the
        // title it landed on, and `touch-action` so it does not ask the browser
        // to zoom instead of counting.
        'group relative flex touch-manipulation flex-col select-none',
        isHeldBack &&
          'opacity-45 transition-opacity duration-150 hover:opacity-100 focus-within:opacity-100',
      )}
    >
      {/* What the fade says, for whoever is not looking at it. First in the
          cell, so it is heard before the drawing it qualifies rather than after
          the link it does not belong to. */}
      {isHeldBack && (
        <span className="sr-only">
          {isBanned ? t('sprite.status.banned') : t('sprite.status.draft')}
        </span>
      )}

      <div className="relative p-2">
        <SpriteView
          value={sprite.pixels}
          label={sprite.title}
          // The lift is the whole hover state of the cell, along with the rule
          // under the title: the drawing is what is being pointed at, and it
          // has no box to tint.
          className="transition-[filter] duration-150 group-hover:drop-shadow-md"
        />

        {/* The lasting half of the answer, and the only half a reader who asked
            for less motion is given. Above the drawing rather than beside it,
            so it costs the cell no height — the grid's tracks are the step's
            and nothing here may add to them. */}
        {sprite.likedByMe && (
          <span className="pointer-events-none absolute right-1 bottom-1 text-accent">
            <span className="sr-only">{t('sprite.like.liked')}</span>
            <HeartIcon
              filled
              className="size-4 drop-shadow-[0_0_2px_var(--color-background)]"
            />
          </span>
        )}

        {burst > 0 && <LikeBurst key={burst} onDone={endBurst} />}
      </div>

      {/* A cartel's voice rather than a heading's — the same mono capitals the
          rest of the page names things in. It is the drawing that carries the
          weight here.

          Centred under the square, and sized by it: `--title` comes from the
          grid's own step (see `tile-size.ts`), which is what keeps a caption the
          same weight relative to the drawing at every size. The fallback is the
          middle step's, for a tile rendered outside a grid that sets it. */}
      <h2 className="mt-1.5 text-center font-mono text-[length:var(--title,0.75rem)] tracking-[0.12em] text-balance uppercase">
        <Link
          to="/s/$slug"
          params={{ slug: sprite.slug }}
          state={{ from }}
          onClick={handleClick}
          className="outline-none after:absolute after:inset-0 group-hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {sprite.title}
        </Link>
      </h2>

      {/* Over the cell rather than under it: the grid's tracks are the size
          step's, and a line that pushed the caption down would move every other
          cell in the row. Cleared by the next gesture and never on a timer —
          a message that takes itself away is one a screen reader may never
          finish. */}
      {failure && (
        <p
          role="alert"
          className="pointer-events-none absolute inset-x-0 bottom-0 bg-background/90 px-1 py-0.5 text-center text-label text-destructive"
        >
          {t('sprite.like.error', { message: failure })}
        </p>
      )}
    </article>
  );
}
