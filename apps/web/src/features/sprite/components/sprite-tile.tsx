import { Link } from '@tanstack/react-router';
import type { SpriteListItem } from '@repo/api';
import { SpriteView } from '@repo/ui';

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
 */
export function SpriteTile({ sprite, from }: SpriteTileProps) {
  return (
    <article className="group relative flex flex-col">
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
          to="/$slug"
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
