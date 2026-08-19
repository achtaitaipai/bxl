import type { ComponentProps } from 'react';
import { ark } from '@ark-ui/react/factory';

import { tv, type VariantProps } from '#lib/tv';

/**
 * A word that is also a setting, marked by a rule under it.
 *
 * Underlined rather than filled: these stand over a wall of drawings, and a row
 * of black lozenges there is a second palette competing with the first. The
 * rule is `border-b-2` in both states so nothing shifts by a pixel when the
 * selection moves — only its colour changes.
 *
 * Which element it is is the caller's business. The feed's category filter is a
 * `<button aria-pressed>`, because it sets a filter in place; a profile's tabs
 * are links with `aria-current`, because each one is an address. Both wear this
 * — the second through `asChild` — and neither gets a `role="tab"`, which would
 * promise arrow-key navigation between panels that are really two pages.
 */
export const underlineTabVariants = tv({
  base: 'cursor-pointer border-b-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
  variants: {
    voice: {
      /** Running text, for a word standing in a sentence. */
      plain:
        'px-2 py-1 text-label tracking-[0.02em] whitespace-nowrap focus-visible:ring-offset-2 focus-visible:ring-offset-background',
      /** The mono capitals a section of the site is labelled in. */
      mono: 'block px-3 py-2 font-mono text-label tracking-[0.16em] uppercase',
    },
    current: {
      true: 'border-foreground text-foreground',
      false: 'border-transparent text-muted-foreground hover:text-foreground',
    },
  },
  compoundVariants: [
    // The word in force also thickens. Only in the plain voice: the mono one is
    // set in capitals already and has nowhere to go.
    { voice: 'plain', current: true, class: 'font-medium' },
  ],
  defaultVariants: { voice: 'plain', current: false },
});

export type UnderlineTabProps = ComponentProps<typeof ark.button> &
  VariantProps<typeof underlineTabVariants>;

export function UnderlineTab({
  voice,
  current,
  className,
  ...props
}: UnderlineTabProps) {
  return (
    <ark.button
      type={props.asChild ? undefined : 'button'}
      className={underlineTabVariants({ voice, current, class: className })}
      {...props}
    />
  );
}
