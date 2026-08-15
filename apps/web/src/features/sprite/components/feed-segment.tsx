import type { ComponentProps, ReactNode } from 'react';

/**
 * One clickable word of the feed's line.
 *
 * The line is a sentence about where the reader is — how many sprites, under
 * which category, in which order — and three of its words open something. So a
 * segment is a word first and a control second: no box, no ground, a dotted rule
 * under it that firms up on hover, and a caret to say there is more behind it.
 *
 * A plain `<button>` rather than `@repo/ui`'s `Button`: every variant there is a
 * box of some kind, and what this needs is the opposite — a control that reads
 * as running text. It spreads whatever it is handed, which is what lets Ark's
 * `MenuTrigger asChild` wear it and put its own `aria-expanded`, `data-state`
 * and handlers on.
 */
export function SegmentTrigger({
  children,
  className,
  /**
   * What the segment is about — « Tri », « Catégorie » — for anyone who cannot
   * see the sentence it stands in.
   *
   * Read out *before* the word on screen rather than instead of it, which is
   * what an `aria-label` here would do: the segment prints its value and the
   * line supplies the field, so a name of « Tri » alone would announce a
   * control whose setting is unreadable. Keeping the visible word inside the
   * name is also what lets « clique sur Récents » work in a speech tool.
   */
  label,
  /**
   * Whether the segment opens something under it. The one that does not is the
   * query put back down into the line: clicking it reopens the field where it
   * left off, and a caret there would promise a list that never comes.
   */
  caret = true,
  ...props
}: ComponentProps<'button'> & { caret?: boolean; label?: string }) {
  return (
    <button
      type="button"
      // `min-w-0` for the `truncate` below: a flex item's `min-width` resolves
      // to its content otherwise, and the segment would push the line past the
      // bar's edge rather than shortening — the sentence is four words long on
      // a phone, and the bar's height is fixed at every width.
      className={`inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 border-b border-dotted border-border px-1 py-0.5 text-label font-medium tracking-[0.02em] whitespace-nowrap text-foreground transition-colors outline-none hover:border-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-[state=open]:border-foreground ${className ?? ''}`}
      {...props}
    >
      {label && <span className="sr-only">{`${label} `}</span>}
      <span className="truncate">{children}</span>
      {caret && (
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="square"
          className="size-3 shrink-0 text-muted-foreground transition-transform [[data-state=open]_&]:rotate-180"
        >
          <path d="m4 6 4 4 4-4" />
        </svg>
      )}
    </button>
  );
}

/**
 * What stands between two segments.
 *
 * A glyph rather than a rule, because the line is punctuated rather than
 * divided: the reader is meant to read « 248 sprites, toutes catégories,
 * récents » as one statement, and a border between the parts turns it into a
 * toolbar again. It is a divider all the same, so it is hidden from anyone
 * listening — the segments either side already say what they are.
 */
export function SegmentDot() {
  return (
    <span aria-hidden className="px-0.5 text-border select-none">
      ·
    </span>
  );
}

/** The part of the line that only reports — the count, and the state behind the caret. */
export function SegmentText({ children }: { children: ReactNode }) {
  return (
    <span className="truncate text-label whitespace-nowrap text-muted-foreground tabular-nums">
      {children}
    </span>
  );
}
