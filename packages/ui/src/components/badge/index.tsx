import type { ComponentProps } from 'react';
import { ark } from '@ark-ui/react/factory';

import { tv, type VariantProps } from '#lib/tv';

export const badgeVariants = tv({
  base: [
    'inline-flex items-center gap-1 rounded-field',
    'px-2 py-1 text-label font-medium tracking-[0.02em] whitespace-nowrap',
  ],
  variants: {
    variant: {
      neutral: 'bg-muted text-muted-foreground',
      accent: 'bg-accent text-accent-foreground',
      outline: 'border border-border text-muted-foreground',
    },
  },
  defaultVariants: {
    variant: 'neutral',
  },
});

export type BadgeProps = ComponentProps<typeof ark.span> &
  VariantProps<typeof badgeVariants>;

export function Badge({ variant, className, ...props }: BadgeProps) {
  return (
    <ark.span
      className={badgeVariants({ variant, class: className })}
      {...props}
    />
  );
}
