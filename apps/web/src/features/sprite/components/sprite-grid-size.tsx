import {
  Button,
  Menu,
  MenuContent,
  MenuItemIndicator,
  MenuItemText,
  MenuPortal,
  MenuPositioner,
  MenuRadioItem,
  MenuRadioItemGroup,
  MenuTrigger,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { MENU_CONTENT_CLASS, MENU_ITEM_CLASS } from '#/features/sprite/menu';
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
 * The grid's own size control: one button, four steps behind it.
 *
 * It was four buttons held down in turn, and that was three too many for a line
 * whose whole point is to be a sentence. A setting the reader touches once does
 * not deserve a permanent seat next to what the page is about — so the four are
 * folded away, and the button that opens them wears the step in force as its
 * icon, which is the one thing the row of buttons said that a word could not.
 *
 * Radio items rather than plain ones: what this menu holds is a choice, and
 * `MenuRadioItemGroup` is what makes « the one in force » a fact a screen reader
 * is told rather than a shade of grey.
 *
 * It takes the value and a callback rather than navigating itself: a feature may
 * not reach into `app/`, and the route is where every other search param of this
 * page is written — same contract as `SpriteSearch`.
 */
export function SpriteGridSize({ value, onChange }: SpriteGridSizeProps) {
  const { t } = useTranslations();
  const label = t('home.sizeLabel');

  return (
    <Menu positioning={{ placement: 'bottom-end', gutter: 8 }}>
      <MenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={label}
          title={label}
          className="shrink-0 px-2 text-muted-foreground"
        >
          <GridIcon tracks={ICON_TRACKS[value]} />
        </Button>
      </MenuTrigger>
      <MenuPortal>
        <MenuPositioner>
          <MenuContent className={MENU_CONTENT_CLASS} aria-label={label}>
            <MenuRadioItemGroup
              value={value}
              onValueChange={({ value: picked }) => {
                // Narrowed rather than cast: the group only ever holds these
                // four, and reading it back out of the tuple is what says so to
                // the type-checker without anybody asserting it.
                const next = SPRITE_TILE_SIZES.find((size) => size === picked);

                if (next) onChange(next);
              }}
            >
              {SPRITE_TILE_SIZES.map((size) => (
                <MenuRadioItem
                  key={size}
                  value={size}
                  className={MENU_ITEM_CLASS}
                >
                  <GridIcon tracks={ICON_TRACKS[size]} />
                  <MenuItemText>{t(TILE_SIZE_KEYS[size])}</MenuItemText>
                  {/* A part rather than a mark drawn under a condition, so what
                      says « this one » is in the accessibility tree too. */}
                  <MenuItemIndicator className="ml-auto pl-3">
                    <span aria-hidden className="block size-1.5 bg-current" />
                  </MenuItemIndicator>
                </MenuRadioItem>
              ))}
            </MenuRadioItemGroup>
          </MenuContent>
        </MenuPositioner>
      </MenuPortal>
    </Menu>
  );
}

/**
 * The step's own picture: an n × n grid of squares, drawn to the same 16px box
 * whatever `n` is — so the four icons read as one thing at four densities
 * rather than as four drawings.
 *
 * The cell size is derived rather than tabulated: with a 2px gutter between
 * tracks, what is left of the box divided by `n` is the square. Inline rather
 * than an icon dependency, like the sort menu's own arrows.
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
      className="size-4 shrink-0"
    >
      {squares}
    </svg>
  );
}
