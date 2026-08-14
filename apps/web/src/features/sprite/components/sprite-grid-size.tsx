import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import {
  SPRITE_TILE_SIZES,
  TILE_SIZE_KEYS,
  type SpriteTileSize,
} from '#/features/sprite/tile-size';

type SpriteGridSizeProps = {
  /** What the address says the grid is drawn at. */
  value: SpriteTileSize;
  /** …and how it is told otherwise. */
  onChange: (size: SpriteTileSize) => void;
  className?: string;
};

/**
 * How many tracks each step's icon draws — the more of them, the smaller the
 * sprites. The last one is a single square, which is what that step is: one
 * sprite per row.
 */
const ICON_TRACKS = {
  small: 4,
  medium: 3,
  large: 2,
  full: 1,
} satisfies Record<SpriteTileSize, number>;

/**
 * The grid's own size control: four steps, the current one held down.
 *
 * Buttons rather than a third select. The strip has no width left for one, and
 * the choice is worth showing rather than opening — a grid of cells says what
 * « moyennes » cannot, and getting from one step to another is one click rather
 * than two. `aria-pressed` is what carries the same thing for a screen reader,
 * and the group's label names what the four are about.
 *
 * It takes the value and a callback rather than navigating itself: a feature may
 * not reach into `app/`, and the route is where every other search param of this
 * page is written — same contract as `SpriteSearch`.
 */
export function SpriteGridSize({
  value,
  onChange,
  className,
}: SpriteGridSizeProps) {
  const { t } = useTranslations();

  return (
    <div
      role="group"
      aria-label={t('home.sizeLabel')}
      className={`flex items-center gap-1 ${className ?? ''}`}
    >
      {SPRITE_TILE_SIZES.map((size) => {
        const current = size === value;
        const label = t(TILE_SIZE_KEYS[size]);

        return (
          <Button
            key={size}
            variant="outline"
            size="sm"
            // Pressed rather than checked: a row of buttons, not a form control
            // — and the same word the like toggle uses for the same idea.
            aria-pressed={current}
            aria-label={label}
            title={label}
            // Squared on the icon, like the reshuffle button beside it — and
            // tighter still on a narrow screen, where the four of them share a
            // line with the search field.
            className={
              current
                ? 'bg-muted px-1.5 text-foreground sm:px-2'
                : 'px-1.5 text-muted-foreground sm:px-2'
            }
            onClick={() => onChange(size)}
          >
            <GridIcon tracks={ICON_TRACKS[size]} />
          </Button>
        );
      })}
    </div>
  );
}

/**
 * The step's own picture: an n × n grid of squares, drawn to the same 16px box
 * whatever `n` is — so the three icons read as one thing at three densities
 * rather than as three drawings.
 *
 * The cell size is derived rather than tabulated: with a 2px gutter between
 * tracks, what is left of the box divided by `n` is the square. Inline rather
 * than an icon dependency, like the reshuffle arrows.
 */
function GridIcon({ tracks }: { tracks: number }) {
  const gap = 2;
  const cell = (16 - gap * (tracks - 1)) / tracks;
  const squares = [];

  for (let row = 0; row < tracks; row += 1) {
    for (let column = 0; column < tracks; column += 1) {
      squares.push(
        <rect
          key={`${row}-${column}`}
          x={column * (cell + gap)}
          y={row * (cell + gap)}
          width={cell}
          height={cell}
        />,
      );
    }
  }

  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      fill="currentColor"
      shapeRendering="crispEdges"
      className="size-4"
    >
      {squares}
    </svg>
  );
}
