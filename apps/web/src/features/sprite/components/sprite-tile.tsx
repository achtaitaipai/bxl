import { Link } from '@tanstack/react-router';
import type { SpriteListItem } from '@repo/api';
import { cn, SpriteView } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_DRAFT } from '@repo/contract/sprite';

import type { BackTo } from '#/hooks/use-back-to';

type SpriteTileProps = {
  sprite: SpriteListItem;
  /**
   * The page this cell is being read on, handed to the fiche as its way back.
   * A prop rather than a hook of its own — see `useBackTo`, which the list above
   * calls once for all of them.
   */
  from?: BackTo;
};

/**
 * One sprite in the grid: the drawing, and the title under it.
 *
 * Nothing else — no byline, no category, no like. A grid is read by scanning
 * it, and every line added to a cell is a line the eye has to skip past on the
 * way to the next drawing; what a sprite is made of and who made it is what
 * following it opens. The drawing stands on the page's own ground, on its drop
 * shadow rather than in a frame, as it does on the fiche.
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
 */
export function SpriteTile({ sprite, from }: SpriteTileProps) {
  const { t } = useTranslations();
  const isDraft = sprite.status === SPRITE_DRAFT;
  // Never both at once in practice — a draft is out of every list a moderator
  // reads a banned row in — but the fade is one state and reads as one.
  const isBanned = Boolean(sprite.banned);
  const isHeldBack = isDraft || isBanned;

  return (
    <article
      className={cn(
        'group relative flex flex-col',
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

      <div className="p-2">
        <SpriteView
          value={sprite.pixels}
          label={sprite.title}
          // The lift is the whole hover state of the cell, along with the rule
          // under the title: the drawing is what is being pointed at, and it
          // has no box to tint.
          className="transition-[filter] duration-150 group-hover:drop-shadow-md"
        />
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
          className="outline-none after:absolute after:inset-0 group-hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {sprite.title}
        </Link>
      </h2>
    </article>
  );
}
