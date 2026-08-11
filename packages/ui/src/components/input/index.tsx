import type { ComponentProps } from 'react';
import { ark } from '@ark-ui/react/factory';

import { tv, type VariantProps } from '#lib/tv';

export const inputVariants = tv({
  base: [
    'flex w-full rounded-field border border-border bg-surface',
    'text-body text-foreground placeholder:text-muted-foreground',
    'transition-colors',
    'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:cursor-not-allowed disabled:opacity-50',
    // Keyed on the attribute, not on a variant: inside a `Field` invalidity
    // comes from the field root, which hands its control `data-invalid`
    // through `asChild` and never touches a React prop of ours.
    'data-invalid:border-destructive data-invalid:focus-visible:ring-destructive',
  ],
  variants: {
    size: {
      sm: 'h-8 px-2.5',
      md: 'h-10 px-3',
      lg: 'h-12 px-4',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

export type InputProps = Omit<ComponentProps<typeof ark.input>, 'size'> &
  VariantProps<typeof inputVariants> & {
    /** Standalone escape hatch — a `Field` marks its own control invalid. */
    invalid?: boolean;
  };

export function Input({ size, invalid, className, ...props }: InputProps) {
  return (
    <ark.input
      // Native `size` is shadowed by the variant, so the styling prop can keep
      // the same name it has on Button.
      className={inputVariants({ size, class: className })}
      // The same two attributes `Field` would set, so both ways in produce one
      // rendering. `props` is spread after: inside a field, the field wins.
      data-invalid={invalid || undefined}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
}
