import type { ComponentProps, ReactNode } from 'react';

import { ChevronDownIcon } from '#components/icons';
import { cn } from '#lib/tv';

export type SentenceTriggerProps = ComponentProps<'button'> & {
  /**
   * What the segment is about — « Sort », « Category » — for anyone who cannot
   * see the sentence it stands in.
   *
   * Read out *before* the word on screen rather than instead of it, which is
   * what an `aria-label` here would do: the segment prints its value and the
   * line supplies the field, so a name of « Sort » alone would announce a
   * control whose setting is unreadable. Keeping the visible word inside the
   * name is also what lets « click Recent » work in a speech tool.
   */
  label?: string;
  /**
   * Whether the segment opens something under it. Turn it off for a word that
   * only reopens what it already says — a caret there promises a list that
   * never comes.
   */
  caret?: boolean;
};

/**
 * One clickable word of a line of state.
 *
 * A sentence is how a screen can say where the reader is — how many sprites,
 * under which category, in which order — while still being the way elsewhere.
 * So a segment is a word first and a control second: no box, no ground, a
 * dotted rule under it that firms up on hover, and a caret to say there is more
 * behind it.
 *
 * A plain `<button>` rather than `Button`: every variant there is a box of some
 * kind, and what this needs is the opposite — a control that reads as running
 * text. It spreads whatever it is handed, which is what lets Ark's
 * `Menu.Trigger asChild` or `Popover.Trigger asChild` wear it and put their own
 * `aria-expanded`, `data-state` and handlers on.
 */
export function SentenceTrigger({
  children,
  className,
  label,
  caret = true,
  ...props
}: SentenceTriggerProps) {
  return (
    <button
      type="button"
      // `min-w-0` for the `truncate` below: a flex item's `min-width` resolves
      // to its content otherwise, and a segment would push its line past the
      // container's edge rather than shortening — the sentence is four words
      // long on a phone, and the bar it sits in has a fixed height.
      className={cn(
        'inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 border-b border-dotted border-border px-1 py-0.5 text-label font-medium tracking-[0.02em] whitespace-nowrap text-foreground transition-colors outline-none hover:border-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-[state=open]:border-foreground',
        className,
      )}
      {...props}
    >
      {label && <span className="sr-only">{`${label} `}</span>}
      <span className="truncate">{children}</span>
      {caret && (
        <ChevronDownIcon className="size-3 shrink-0 text-muted-foreground transition-transform [[data-state=open]_&]:rotate-180" />
      )}
    </button>
  );
}

/**
 * What stands between two segments.
 *
 * A glyph rather than a rule, because the line is punctuated rather than
 * divided: the reader is meant to read « 248 sprites, all categories, recent »
 * as one statement, and a border between the parts turns it into a toolbar
 * again. It is a divider all the same, so it is hidden from anyone listening —
 * the segments either side already say what they are.
 */
export function SentenceDot() {
  return (
    <span aria-hidden className="px-0.5 text-border select-none">
      ·
    </span>
  );
}

export type SentenceTextProps = { children: ReactNode };

/** The part of the line that only reports — a count, a state behind no caret. */
export function SentenceText({ children }: SentenceTextProps) {
  return (
    <span className="truncate text-label whitespace-nowrap text-muted-foreground tabular-nums">
      {children}
    </span>
  );
}
