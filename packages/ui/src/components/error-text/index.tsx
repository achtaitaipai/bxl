import type { ComponentProps } from 'react';

import { tv, type VariantProps } from '#lib/tv';

/**
 * A line that says what did not happen.
 *
 * `role="alert"` is baked in rather than left to the caller: announcing the
 * failure is the one piece of wiring nobody should retype, and it is why this
 * component exists at all. The corollary is that the caller keeps the
 * conditional — an `ErrorText` is only ever *mounted with* its error, which is
 * exactly what makes the role fire.
 *
 * A container that stays mounted and toggles its content instead — the studio's
 * reserved message line — must keep carrying its own `role="alert"`, and must
 * not put an `ErrorText` inside it: two nested alerts announce twice.
 */
export const errorTextVariants = tv({
  base: 'text-destructive',
  variants: {
    size: {
      sm: 'text-sm',
      xs: 'text-xs',
    },
    // The auth card's shape: a failure that owns a whole form gets a frame,
    // one that annotates a control does not.
    boxed: {
      true: 'rounded-field border border-destructive px-3 py-2',
    },
  },
  defaultVariants: {
    size: 'sm',
  },
});

export type ErrorTextProps = ComponentProps<'p'> &
  VariantProps<typeof errorTextVariants>;

export function ErrorText({
  size,
  boxed,
  className,
  ...props
}: ErrorTextProps) {
  return (
    <p
      role="alert"
      className={errorTextVariants({ size, boxed, class: className })}
      {...props}
    />
  );
}
