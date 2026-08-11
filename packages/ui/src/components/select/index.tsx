import type { ComponentProps } from 'react';
import { ark } from '@ark-ui/react/factory';

import { tv, type VariantProps } from '#lib/tv';

/**
 * A native `<select>`, styled to match `Input`.
 *
 * Ark's own `Select` is a listbox built from a collection, a portal and a
 * positioner — the right call for multi-select or rich option content, and
 * overkill for a plain one-of-six choice. The chevron comes from the
 * `select-chevron` utility in `styles.css`, which also drops the OS appearance.
 */
export const selectVariants = tv({
  base: [
    'select-chevron flex w-full rounded-field border border-border bg-surface',
    'text-body text-foreground',
    'cursor-pointer transition-colors',
    'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:cursor-not-allowed disabled:opacity-50',
    // See the note on the same line in `input` — the attribute is what `Field`
    // sets, the prop below is the standalone way to the same place.
    'data-invalid:border-destructive data-invalid:focus-visible:ring-destructive',
  ],
  variants: {
    size: {
      sm: 'h-8 pl-2.5',
      md: 'h-10 pl-3',
      lg: 'h-12 pl-4',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

export type SelectProps = Omit<ComponentProps<typeof ark.select>, 'size'> &
  VariantProps<typeof selectVariants> & {
    /** Standalone escape hatch — a `Field` marks its own control invalid. */
    invalid?: boolean;
  };

export function Select({ size, invalid, className, ...props }: SelectProps) {
  return (
    <ark.select
      // Native `size` (visible row count) is shadowed by the variant, as on Input.
      className={selectVariants({ size, class: className })}
      data-invalid={invalid || undefined}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
}
