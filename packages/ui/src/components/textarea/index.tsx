import type { ComponentProps } from 'react';
import { ark } from '@ark-ui/react/factory';

import { tv, type VariantProps } from '#lib/tv';

export const textareaVariants = tv({
  base: [
    'flex w-full rounded-field border border-border bg-surface',
    'py-2 text-body text-foreground placeholder:text-muted-foreground',
    'resize-y transition-colors',
    'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:cursor-not-allowed disabled:opacity-50',
    // See the note on the same line in `input` — the attribute is what `Field`
    // sets, the prop below is the standalone way to the same place.
    'data-invalid:border-destructive data-invalid:focus-visible:ring-destructive',
  ],
  variants: {
    size: {
      sm: 'min-h-16 px-2.5',
      md: 'min-h-24 px-3',
      lg: 'min-h-32 px-4',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

export type TextareaProps = ComponentProps<typeof ark.textarea> &
  VariantProps<typeof textareaVariants> & {
    /** Standalone escape hatch — a `Field` marks its own control invalid. */
    invalid?: boolean;
  };

export function Textarea({
  size,
  invalid,
  className,
  ...props
}: TextareaProps) {
  return (
    <ark.textarea
      className={textareaVariants({ size, class: className })}
      data-invalid={invalid || undefined}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
}
