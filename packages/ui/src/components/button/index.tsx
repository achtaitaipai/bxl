import type { ComponentProps } from 'react';
import { ark } from '@ark-ui/react/factory';

import { tv, type VariantProps } from '#lib/tv';

export const buttonVariants = tv({
  base: [
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-field',
    'text-label font-medium tracking-[0.02em] whitespace-nowrap',
    'cursor-pointer transition-colors',
    'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:pointer-events-none disabled:opacity-50',
  ],
  variants: {
    variant: {
      solid: 'bg-accent text-accent-foreground hover:bg-accent/90',
      outline: 'border border-border bg-surface hover:bg-muted',
      ghost: 'text-foreground hover:bg-muted',
      destructive:
        'bg-destructive text-destructive-foreground hover:bg-destructive/90',
    },
    size: {
      sm: 'h-8 px-3',
      md: 'h-10 px-4',
      lg: 'h-12 px-6 text-body',
    },
  },
  defaultVariants: {
    variant: 'solid',
    size: 'md',
  },
});

export type ButtonProps = ComponentProps<typeof ark.button> &
  VariantProps<typeof buttonVariants>;

export function Button({ variant, size, className, ...props }: ButtonProps) {
  return (
    <ark.button
      type={props.asChild ? undefined : 'button'}
      className={buttonVariants({ variant, size, class: className })}
      {...props}
    />
  );
}
