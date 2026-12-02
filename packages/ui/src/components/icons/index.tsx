import type { ComponentProps } from 'react';

export type IconProps = ComponentProps<'svg'>;

/**
 * The app's own glyphs, drawn here rather than pulled from an icon pack.
 *
 * A sprite editor's chrome is part of its drawing: these are set with square
 * caps where they read as chrome (the search lens, the crosses, the carets) so
 * they sit in the same pixel voice as the art they stand beside — a rounded
 * stock icon next to an 8×8 drawing looks borrowed. The glyphs that quote a
 * shape the reader already knows from elsewhere (the heart, the share sheet,
 * the copy under the remix) keep the rounded caps they are known by.
 *
 * No size of its own: an icon is always sized by the control it sits in, so the
 * caller's `className` (`size-4`, `size-5`) is the one place a dimension lives.
 * `aria-hidden` by default — every one of these stands beside or inside a named
 * control, and a picture repeating the name is noise to a screen reader.
 */
function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      {...props}
    >
      {children}
    </svg>
  );
}

/** A lens over what the reader is about to name. */
export function SearchIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="square" {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </Icon>
  );
}

/** The cross that dismisses — a glyph, where the dialogs' way out is a `×` character. */
export function CloseIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="square" {...props}>
      <path d="M5 5l14 14M19 5L5 19" />
    </Icon>
  );
}

/**
 * A frame with a column ruled off its left side — the sidebar that folds, drawn
 * as what it is, so the same glyph reads as « open it » and « put it away ».
 */
export function SidebarIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="square" {...props}>
      <path d="M4 4h16v16H4zM9 4v16" />
    </Icon>
  );
}

/**
 * Settings to adjust: three rules, each with its square knob somewhere along it.
 * What the filters are when they are not a column — a sheet on a phone opens
 * from a button that says « filters », not « sidebar ».
 */
export function FilterIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="square" {...props}>
      <path d="M4 6h16M4 12h16M4 18h16" />
      <path
        d="M7 4h4v4H7zM13 10h4v4h-4zM9 16h4v4H9z"
        fill="currentColor"
        stroke="none"
      />
    </Icon>
  );
}

/** The categories: four boxes, one of them the one picked. */
export function CategoryIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="square" {...props}>
      <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" />
      <path d="M14 14h6v6h-6z" fill="currentColor" />
    </Icon>
  );
}

/** An ordering: three rules, each shorter than the one above it. */
export function SortIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="square" {...props}>
      <path d="M4 6h16M4 12h11M4 18h6" />
    </Icon>
  );
}

/**
 * The like. Rounded rather than squared: this glyph belongs to the reader's
 * whole web, not to this app's chrome, and a pixelated heart reads as a
 * different word. `filled` is the state the control wears once acted on.
 */
export function HeartIcon({
  filled,
  ...props
}: IconProps & { filled?: boolean }) {
  return (
    <Icon
      fill={filled ? 'currentColor' : 'none'}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l8.8 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8Z" />
    </Icon>
  );
}

/**
 * The platform's own glyph — a box with an arrow leaving it. The control it
 * sits on opens the machine's share sheet, so it wears the mark that sheet is
 * known by, rounded caps included.
 */
export function ShareIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M12 15V3m0 0 3.5 3.5M12 3 8.5 6.5" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </Icon>
  );
}

/**
 * The bell of the notification panel.
 *
 * Rounded, with the heart and the remix rather than with the chrome: it stands
 * for a thing readers know from every other site they use, and a squared bell
 * would read as a different word. `filled` is what it wears while something is
 * waiting, so the badge beside it is a count and not the news itself.
 */
export function BellIcon({
  filled,
  ...props
}: IconProps & { filled?: boolean }) {
  return (
    <Icon
      fill={filled ? 'currentColor' : 'none'}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {/* The hood, sitting on its rim. */}
      <path d="M18 8.5a6 6 0 1 0-12 0c0 5-2 6.5-2 6.5h16s-2-1.5-2-6.5Z" />
      {/* And the clapper, drawn open so it reads at 16px. */}
      <path d="M13.7 19a2 2 0 0 1-3.4 0" />
    </Icon>
  );
}

/**
 * The remix: a drawing, and a new one taken from it. Borrowed from the copy
 * glyph every desktop knows, with a plus on the front frame, because the
 * control does exactly that: it copies the drawing into a new artboard.
 *
 * It replaces GitHub's fork, which only reads as a word to people who have
 * used GitHub. A site for drawing cannot count on that.
 */
export function RemixIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="round" strokeLinejoin="round" {...props}>
      {/* The original, behind — only the corner the copy leaves showing. */}
      <path d="M5 15a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2" />
      {/* And the one about to be made, in front. */}
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M15 12v6M12 15h6" />
    </Icon>
  );
}

/** An arrow coming down into a tray. */
export function DownloadIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M12 3v11m0 0 4-4m-4 4-4-4" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </Icon>
  );
}

/**
 * The caret that says there is more behind a word. Drawn light — at the 12px it
 * is shown at, a 2px stroke is a wedge rather than a chevron. The turn on an
 * open trigger belongs to the caller (`data-state` lands there), so the
 * `rotate-180` lives in its `className`, not here.
 */
export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon
      viewBox="0 0 16 16"
      strokeWidth={1.5}
      strokeLinecap="square"
      {...props}
    >
      <path d="m4 6 4 4 4-4" />
    </Icon>
  );
}

/**
 * An n × n grid of squares, drawn to the same 16px box whatever `tracks` is —
 * so a family of these reads as one thing at several densities rather than as
 * several drawings. Filled rather than stroked, its own `<svg>` rather than the
 * base: `crispEdges` and a fill are the whole point of it.
 *
 * The cell size is derived rather than tabulated: with a 2px gutter between
 * tracks, what is left of the box divided by `tracks` is the square.
 */
export function GridIcon({ tracks, ...props }: IconProps & { tracks: number }) {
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
      {...props}
    >
      {squares}
    </svg>
  );
}

/**
 * « There is more here » — the trigger of a menu that gathers what a page can do
 * with a thing: download it, pass it on, report it.
 *
 * Three squares rather than three circles, and square caps with them: this is
 * chrome, and at 20px a round dot on a screen that draws everything else on a
 * grid is the one shape that looks imported.
 */
export function MoreIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="square" {...props}>
      <path d="M5 12h.01M12 12h.01M19 12h.01" />
    </Icon>
  );
}

/**
 * A link, as the thing that gets copied. Rounded, like the share sheet beside
 * it: two interlocking links is a shape the reader knows from every other site,
 * and squaring it would make it a different word.
 */
export function LinkIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
    </Icon>
  );
}

/**
 * Drawing, and editing. A pencil over the thing it writes on, square-capped
 * like the rest of the chrome: at 16px a rounded nib is a smudge, and this
 * glyph stands in a column with the caret and the flag rather than with the
 * heart. It is also what starts a drawing in the header, where a plus only
 * said « new » and left out what the new thing was.
 */
export function PencilIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="square" strokeLinejoin="miter" {...props}>
      <path d="M4 20v-4L16 4l4 4L8 20H4Z" />
      <path d="m14 6 4 4" />
    </Icon>
  );
}

/**
 * Claiming a drawing nobody signed: a signature over its ruled line.
 *
 * Rounded caps, against the square-capped chrome it sits with in the menu — and
 * deliberately, for the reason the heart and the remix keep theirs: this is not a
 * tool, it is a hand. The stroke is one continuous curve rather than a legible
 * letter, because a signature read at 16px is a gesture and not a name.
 */
export function SignatureIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 15c2.5 0 3-9 5-9s1.5 9 3.5 9 2-5 3.5-5 1 3 4 3" />
      <path d="M4 20h16" />
    </Icon>
  );
}

/** Deleting. A bin with its lid off — the one gesture nothing puts back. */
export function TrashIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="square" strokeLinejoin="miter" {...props}>
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="m6 7 1 13h10l1-13" />
    </Icon>
  );
}

/**
 * The ban: the sign that means « not this ». A moderator's glyph, and the only
 * one in the menu that is about somebody else's work.
 */
export function BanIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="square" {...props}>
      <circle cx="12" cy="12" r="8" />
      <path d="m6.3 6.3 11.4 11.4" />
    </Icon>
  );
}

/**
 * The report. A flag on a mast, square-capped — this one is chrome rather than a
 * borrowed shape, and it is deliberately plain: the glyph a reader is looking
 * for when something is wrong should not be decorated.
 */
export function FlagIcon(props: IconProps) {
  return (
    <Icon strokeLinecap="square" strokeLinejoin="miter" {...props}>
      <path d="M5 21V4" />
      <path d="M5 4h13l-2.5 4L18 12H5" />
    </Icon>
  );
}

/** The six sides of a die, by the number of pips on each. */
export type DieFace = 1 | 2 | 3 | 4 | 5 | 6;

// The three tracks a pip can sit on, across and down the die's nine squares.
const NEAR = 2;
const MIDDLE = 4;
const FAR = 6;

const CORNERS = [
  [NEAR, NEAR],
  [FAR, NEAR],
  [NEAR, FAR],
  [FAR, FAR],
] as const;

const PIPS: Record<DieFace, readonly (readonly [number, number])[]> = {
  1: [[MIDDLE, MIDDLE]],
  2: [
    [FAR, NEAR],
    [NEAR, FAR],
  ],
  3: [
    [FAR, NEAR],
    [MIDDLE, MIDDLE],
    [NEAR, FAR],
  ],
  4: CORNERS,
  5: [...CORNERS, [MIDDLE, MIDDLE]],
  6: [...CORNERS, [NEAR, MIDDLE], [FAR, MIDDLE]],
};

/**
 * A die, drawn the way everything else on this site is drawn: square by square
 * on a grid of its own — nine by nine — filled with `crispEdges`, like
 * `GridIcon`. At the 18px it is shown at, one square of it is two pixels of the
 * screen, which is also the stroke every other glyph here is drawn with.
 *
 * The corners are left out rather than rounded, which is how a pixel drawing
 * rounds anything. `face` is the side that is up: the control that rolls it
 * lands on a new one every time it is pressed.
 */
export function DiceIcon({
  face = 5,
  ...props
}: IconProps & { face?: DieFace }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 9 9"
      fill="currentColor"
      shapeRendering="crispEdges"
      {...props}
    >
      <path d="M1 0h7v1H1zM1 8h7v1H1zM0 1h1v7H0zM8 1h1v7H8z" />
      {PIPS[face].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} />
      ))}
    </svg>
  );
}
