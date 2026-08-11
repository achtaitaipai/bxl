import type { ComponentProps } from 'react';
import { ark } from '@ark-ui/react/factory';

import { cn } from '#lib/tv';

export type CardProps = ComponentProps<typeof ark.div>;

export function Card({ className, ...props }: CardProps) {
  return (
    <ark.div
      className={cn('rounded-field bg-surface p-6 text-foreground', className)}
      {...props}
    />
  );
}
